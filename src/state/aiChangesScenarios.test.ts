import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * A CHANGES CARD, END TO END — from a scripted Gemini reply to the store and
 * back again on Undo.
 *
 * `fetch` is a queue of scripted replies; everything else is the real path:
 * `sendMessage` validating the block and checking each change against the
 * store, the card's `from → to` read at that moment, `applyChanges` writing
 * through the money store's own actions, and the one Undo that has to put every
 * budget back EXACTLY — including one that did not exist before.
 */
let storedKey: string | null = null;
vi.mock('../lib/ai/secureKey', () => ({
  getKey: async () => storedKey,
  setKey: async () => true,
  clearKey: async () => {
    storedKey = null;
  },
}));

import { applyChanges, discardChanges, sendMessage } from './aiActions';
import { sanitizeAi, useAi, type ChangesChatBlock } from './aiStore';
import { seedCategories, useMoney } from './moneyStore';
import { useSettings } from './settingsStore';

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
const sent: string[] = [];

function reply(items: unknown[], why = 'Here is what I would change.'): Answer {
  const blocks = [
    { type: 'text', text: 'Sure.' },
    { type: 'changes_proposal', changes: { items, why } },
  ];
  return {
    status: 200,
    body: { candidates: [{ content: { parts: [{ text: JSON.stringify({ blocks }) }] } }] },
  };
}

/** Ask, with this reply scripted; the model message's id and its card. */
async function ask(answer: Answer): Promise<{ id: string; card: ChangesChatBlock | undefined }> {
  answers.push(answer);
  await sendMessage('change some budgets');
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

/** Everything a card can touch, as plain data. */
function snapshot() {
  return JSON.parse(
    JSON.stringify({
      budgets: useMoney.getState().budgets ?? null,
      amounts: useMoney.getState().amounts,
    }),
  );
}

const budgetOf = (categoryId: string) =>
  useMoney.getState().budgets?.find((b) => b.categoryId === categoryId)?.monthly;

beforeEach(() => {
  storedKey = 'AIzaSyTESTKEY-1234567890abcdef';
  answers = [];
  sent.length = 0;
  useAi.setState({ ...sanitizeAi({}), pending: false, retrying: false });
  useAi.getState().markReady(500);
  useSettings.getState().resetToDefaults();
  useSettings.setState({ language: 'en' });
  useMoney.setState({
    categories: CATEGORIES,
    amounts: [],
    budgets: [{ categoryId: 'food', monthly: 400, alerts: true }],
  });
  vi.stubGlobal('fetch', async (_url: string, init: { body?: string }) => {
    sent.push(init.body ?? '');
    const next = answers.shift();
    if (!next) throw new TypeError('Network request failed');
    return { status: next.status, text: async () => JSON.stringify(next.body) };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a card, once', () => {
  it('is applied once: a second Apply, or one after Discard, is refused', async () => {
    const { id } = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 300 }]),
    );
    expect(applyChanges(id)).not.toBeNull();
    const after = snapshot();
    expect(applyChanges(id)).toBeNull();
    expect(snapshot()).toEqual(after);

    const second = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 999 }]),
    );
    discardChanges(second.id);
    expect(cardOf(second.id)?.status).toBe('discarded');
    expect(applyChanges(second.id)).toBeNull();
    expect(budgetOf('food')).toBe(300);
  });

  it('refuses a message that is not there, or has no card', async () => {
    expect(applyChanges('nope')).toBeNull();
    const { id } = await ask(
      reply([{ target: 'budget', id: 'nope', field: 'monthly', number: 9 }]),
    );
    expect(cardOf(id)).toBeUndefined();
    expect(applyChanges(id)).toBeNull();
  });

  it('skips a category archived since the answer; with nothing left, nothing is applied', async () => {
    const { id } = await ask(
      reply([
        { target: 'budget', id: 'health', field: 'monthly', number: 30 },
        { target: 'budget', id: 'food', field: 'monthly', number: 30 },
      ]),
    );
    useMoney.getState().archiveCategory('health');
    const applied = applyChanges(id);
    expect(applied?.message).toBe('1 changes applied');
    expect(budgetOf('food')).toBe(30);

    const lone = await ask(
      reply([{ target: 'budget', id: 'entertainment', field: 'monthly', number: 30 }]),
    );
    useMoney.getState().archiveCategory('entertainment');
    expect(applyChanges(lone.id)).toBeNull();
    expect(cardOf(lone.id)?.status).toBe('pending');
  });

  it('a card with nothing applicable is said as its reason', async () => {
    const { card } = await ask(
      reply(
        [{ target: 'budget', id: 'salary', field: 'monthly', number: 5 }],
        'Income takes no budget.',
      ),
    );
    expect(card).toBeUndefined();
    const last = useAi.getState().chat.at(-1)!;
    expect(last.role === 'model' && last.blocks).toEqual([
      { type: 'text', text: 'Sure.' },
      { type: 'text', text: 'Income takes no budget.' },
    ]);
  });

  it('its status survives a relaunch, and the next question tells the model what became of it', async () => {
    const { id } = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 300 }]),
    );
    applyChanges(id);
    const back = sanitizeAi(
      JSON.parse(JSON.stringify({ chats: { Expenses: useAi.getState().chat } })),
    );
    const message = back.chat.find((m) => m.id === id);
    const block =
      message?.role === 'model' ? message.blocks.find((b) => b.type === 'changes') : undefined;
    expect(block).toMatchObject({ type: 'changes', status: 'accepted' });

    answers.push(reply([{ target: 'budget', id: 'food', field: 'monthly', number: 200 }]));
    await sendMessage('and now?');
    const body = JSON.parse(sent.at(-1)!);
    const turn = body.contents.at(-1).parts[0].text as string;
    expect(turn).toContain('changes: APPLIED');
  });

  it('an Undo after New chat marks the filed card pending again', async () => {
    const { id } = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 300 }]),
    );
    const applied = applyChanges(id)!;
    useAi.getState().clearChat();
    applied.undo();
    expect(budgetOf('food')).toBe(400);
    const filed = useAi.getState().archive[0].messages.find((m) => m.id === id);
    const block =
      filed?.role === 'model' ? filed.blocks.find((b) => b.type === 'changes') : undefined;
    expect(block).toMatchObject({ status: 'pending' });
  });
});

describe('an Expenses card', () => {
  it('a change, a first budget; an income category and other apps’ targets refused; Undo restores budgets exactly', async () => {
    const before = snapshot();
    const { id, card } = await ask(
      reply([
        { target: 'budget', id: 'food', field: 'monthly', number: 300 },
        { target: 'budget', id: 'health', field: 'budget', number: 50 },
        { target: 'budget', id: 'salary', field: 'monthly', number: 1000 },
        { target: 'exercise', id: 'ex_bench', field: 'rest', number: 30 },
        { target: 'task', id: 't_read', field: 'archive' },
      ]),
    );
    expect(card?.changes.map((c) => c.target === 'budget' && c.id)).toEqual(['food', 'health']);
    expect(card?.rows.map((r) => [r.subject, r.from === '', r.to !== ''])).toEqual([
      ['Food', false, true],
      ['Health', true, true],
    ]);

    const applied = applyChanges(id)!;
    expect(useMoney.getState().budgets).toEqual([
      { categoryId: 'food', monthly: 300, alerts: true },
      { categoryId: 'health', monthly: 50 },
    ]);

    applied.undo();
    expect(snapshot()).toEqual(before);
  });

  it('removing the only budget, and its Undo', async () => {
    const before = snapshot();
    const { id } = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 0 }]),
    );
    const applied = applyChanges(id)!;
    expect(useMoney.getState().budgets ?? []).toEqual([]);
    applied.undo();
    expect(snapshot()).toEqual(before);
  });

  it('a first budget on a log that had none, and its Undo', async () => {
    useMoney.setState({ budgets: undefined });
    const before = snapshot();
    const { id } = await ask(
      reply([{ target: 'budget', id: 'food', field: 'monthly', number: 250 }]),
    );
    const applied = applyChanges(id)!;
    expect(useMoney.getState().budgets).toEqual([{ categoryId: 'food', monthly: 250 }]);
    applied.undo();
    expect(snapshot()).toEqual(before);
  });
});

describe('the scale of a fresh cents log', () => {
  it('an amount from a card pins the scale it was written in', async () => {
    useSettings.getState().setCurrencyCode('USD');
    useMoney.setState({
      categories: CATEGORIES,
      amounts: [],
      budgets: undefined,
      scale: undefined,
      accounts: useMoney.getState().accounts.map((a) => ({ ...a, opening: 0 })),
    });
    // 12.50 USD, in the minor units the context told the model about.
    const { id } = await ask(
      reply([{ target: 'amount', id: 'food', field: 'add', number: 1250, text: 'lunch' }]),
    );
    expect(applyChanges(id)).not.toBeNull();
    expect(useMoney.getState().amounts.map((a) => a.value)).toEqual([1250]);
    // Without the pin the log, no longer empty, fell back to whole units and
    // read that lunch as 1,250 dollars.
    expect(useMoney.getState().scale).toBe(2);
  });
});
