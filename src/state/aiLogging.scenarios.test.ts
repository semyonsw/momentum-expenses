import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * THE LOGGING CARD, END TO END — "I spent 12 on lunch", "got my salary".
 *
 * The same harness as `aiChangesScenarios.test.ts`: `fetch` is a queue of
 * scripted Gemini replies and everything else is the real path — `sendMessage`
 * validating the block against the store, `applyChanges` writing through the
 * money store's own actions, and the one Undo. What is different about an
 * amount is that it ADDS a row rather than tuning a value, so the Undo cannot be
 * "write the old value back": it has to delete exactly the amounts it made.
 */
let storedKey: string | null = null;
vi.mock('../lib/ai/secureKey', () => ({
  getKey: async () => storedKey,
  setKey: async () => true,
  clearKey: async () => {
    storedKey = null;
  },
}));

import { applyChanges, sendMessage } from './aiActions';
import { sanitizeAi, useAi, type ChangesChatBlock } from './aiStore';
import { seedAccounts, seedCategories, useMoney } from './moneyStore';
import { useSettings } from './settingsStore';
import { dayKey } from '../lib/days';

const TODAY = dayKey(new Date());
const YESTERDAY = (() => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
})();
const TOMORROW = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return dayKey(d);
})();

const CATEGORIES = [
  ...seedCategories,
  {
    id: 'salary',
    name: 'Salary',
    glyph: '💰',
    direction: 'income' as const,
    order: 0,
    archivedAt: null,
  },
];

/* ------------------------------------------------------------------ */
/* Scripted Gemini                                                     */
/* ------------------------------------------------------------------ */

type Answer = { status: number; body: unknown };
let answers: Answer[] = [];

function reply(items: unknown[], why = 'Logged.'): Answer {
  const blocks = [
    { type: 'text', text: 'Sure.' },
    { type: 'changes_proposal', changes: { items, why } },
  ];
  return {
    status: 200,
    body: { candidates: [{ content: { parts: [{ text: JSON.stringify({ blocks }) }] } }] },
  };
}

async function ask(answer: Answer): Promise<{ id: string; card: ChangesChatBlock | undefined }> {
  answers.push(answer);
  await sendMessage('log this');
  const last = useAi.getState().chat.at(-1)!;
  if (last.role !== 'model') throw new Error(`no answer: ${JSON.stringify(last)}`);
  const card = last.blocks.find((b): b is ChangesChatBlock => b.type === 'changes');
  return { id: last.id, card };
}

const cardOf = (id: string) => {
  const message = useAi.getState().chat.find((m) => m.id === id);
  return message?.role === 'model'
    ? message.blocks.find((b): b is ChangesChatBlock => b.type === 'changes')
    : undefined;
};

/** Everything a logging card can touch, as plain data. */
function snapshot() {
  return JSON.parse(
    JSON.stringify({
      amounts: useMoney.getState().amounts,
      budgets: useMoney.getState().budgets ?? null,
    }),
  );
}

beforeEach(() => {
  storedKey = 'AIzaSyTESTKEY-1234567890abcdef';
  answers = [];
  useAi.setState({ ...sanitizeAi({}), pending: false, retrying: false });
  useAi.getState().markReady(500);
  useSettings.getState().resetToDefaults();
  useSettings.setState({ language: 'en' });
  useMoney.setState({
    accounts: seedAccounts,
    categories: CATEGORIES,
    amounts: [],
    budgets: [{ categoryId: 'food', monthly: 400, alerts: true }],
  });
  vi.stubGlobal('fetch', async () => {
    const next = answers.shift();
    if (!next) throw new TypeError('Network request failed');
    return { status: next.status, text: async () => JSON.stringify(next.body) };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('an amount on an Expenses card', () => {
  it('is checked on the way in: a future day, an unknown category, a zero, a target this app does not have are dropped', async () => {
    const before = snapshot();
    const { card } = await ask(
      reply([
        { target: 'amount', field: 'add', id: 'food', number: 12.4, text: 'lunch' },
        { target: 'income', field: 'add', id: 'salary', number: 1000, day: YESTERDAY },
        { target: 'amount', field: 'add', id: 'food', number: 5, day: TOMORROW },
        { target: 'amount', field: 'add', id: 'nope', number: 5 },
        { target: 'amount', field: 'add', id: 'food', number: 0 },
        { target: 'bodyweight', field: 'log', number: 81 },
      ]),
    );
    expect(card?.changes).toEqual([
      {
        target: 'amount',
        field: 'add',
        id: 'food',
        direction: 'expense',
        value: 12,
        day: TODAY,
        note: 'lunch',
      },
      {
        target: 'amount',
        field: 'add',
        id: 'salary',
        direction: 'income',
        value: 1000,
        day: YESTERDAY,
        note: '',
      },
    ]);
    expect(card?.rows.map((r) => [r.subject, r.label.split(' · ')[0], r.from])).toEqual([
      ['Food · lunch', 'New expense', ''],
      ['Salary', 'New income', ''],
    ]);
    // Drawing the card writes nothing.
    expect(snapshot()).toEqual(before);
  });

  it('Apply adds each amount on its day and account; Undo deletes exactly those', async () => {
    useMoney.getState().addAmount({
      categoryId: 'food',
      accountId: 'cash',
      direction: 'expense',
      value: 3,
      when: { kind: 'day', date: YESTERDAY },
      note: 'already here',
    });
    const before = snapshot();

    const { id } = await ask(
      reply([
        { target: 'amount', field: 'add', id: 'food', number: 12, text: 'lunch' },
        { target: 'amount', field: 'add', id: 'food', number: 12, text: 'lunch', day: YESTERDAY },
        { target: 'amount', field: 'add', id: 'salary', number: 900, account: 'online' },
      ]),
    );
    const applied = applyChanges(id);
    expect(applied?.message).toBe('3 changes applied');

    const added = useMoney.getState().amounts.filter((a) => a.note !== 'already here');
    expect(
      added.map((a) => [a.categoryId, a.accountId, a.direction, a.value, a.when, a.note]),
    ).toEqual([
      ['food', 'cash', 'expense', 12, { kind: 'day', date: TODAY }, 'lunch'],
      ['food', 'cash', 'expense', 12, { kind: 'day', date: YESTERDAY }, 'lunch'],
      ['salary', 'online', 'income', 900, { kind: 'day', date: TODAY }, ''],
    ]);
    expect(new Set(added.map((a) => a.id)).size).toBe(3);
    expect(cardOf(id)?.status).toBe('accepted');

    applied!.undo();
    expect(useMoney.getState().amounts).toEqual(before.amounts);
    expect(cardOf(id)?.status).toBe('pending');
  });

  it('an account that is not there falls back to the first live one', async () => {
    const { id } = await ask(
      reply([{ target: 'amount', field: 'add', id: 'food', number: 7, account: 'acct_gone' }]),
    );
    applyChanges(id);
    expect(useMoney.getState().amounts.map((a) => a.accountId)).toEqual(['cash']);
  });

  it('a category archived since the answer is skipped; with nothing left, nothing is applied', async () => {
    const { id } = await ask(
      reply([
        { target: 'amount', field: 'add', id: 'food', number: 12 },
        { target: 'amount', field: 'add', id: 'health', number: 30 },
      ]),
    );
    useMoney.getState().archiveCategory('health');
    const applied = applyChanges(id);
    expect(applied?.message).toBe('1 changes applied');
    expect(useMoney.getState().amounts.map((a) => a.categoryId)).toEqual(['food']);

    const lone = await ask(
      reply([{ target: 'amount', field: 'add', id: 'entertainment', number: 9 }]),
    );
    useMoney.getState().archiveCategory('entertainment');
    const amounts = useMoney.getState().amounts;
    expect(applyChanges(lone.id)).toBeNull();
    expect(useMoney.getState().amounts).toEqual(amounts);
    expect(cardOf(lone.id)?.status).toBe('pending');
  });

  it('mixed with a budget: Apply writes both, Undo restores both exactly', async () => {
    const before = snapshot();
    const { id } = await ask(
      reply([
        { target: 'budget', id: 'food', field: 'monthly', number: 300 },
        { target: 'amount', field: 'add', id: 'food', number: 25, text: 'groceries' },
        { target: 'budget', id: 'health', field: 'monthly', number: 50 },
      ]),
    );
    const applied = applyChanges(id)!;
    expect(applied.message).toBe('3 changes applied');
    expect(useMoney.getState().budgets).toEqual([
      { categoryId: 'food', monthly: 300, alerts: true },
      { categoryId: 'health', monthly: 50 },
    ]);
    expect(useMoney.getState().amounts).toHaveLength(1);

    applied.undo();
    expect(snapshot()).toEqual(before);
  });
});
