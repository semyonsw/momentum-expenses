import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it } from 'vitest';

import { applyBackup, exportBackupText } from './dataTransfer';
import {
  sanitizeMoney,
  seedAccounts,
  seedCategories,
  useMoney,
  type MoneyValue,
} from './moneyStore';
import { DEFAULT_SETTINGS, useSettings } from './settingsStore';
import { sanitizeAi, useAi } from './aiStore';
import { parseBackup } from '../lib/backup';

/**
 * A backup is the one way money gets onto a new phone, so it is tested the way
 * it is used: a full log — subsections, both directions, a transfer, a cents
 * scale, every plan — out to text and back in, and nothing changes. Then the
 * other half of the contract: a file that is NOT a money log must be refused at
 * the parse, before `applyBackup` has had a chance to replace the user's log
 * with the empty one `sanitizeMoney` makes of junk.
 */

const fullLog = (): MoneyValue =>
  sanitizeMoney({
    accounts: [
      ...seedAccounts,
      { ...seedAccounts[0], id: 'acc_x', name: 'Savings', order: 2, opening: -1250 },
    ],
    categories: [
      ...seedCategories,
      {
        id: 'salary',
        name: 'Salary, net',
        glyph: '💰',
        direction: 'income',
        order: 9,
        archivedAt: null,
      },
      {
        id: 'transfer_out',
        name: 'Transfer',
        glyph: '🔁',
        direction: 'expense',
        order: 10,
        archivedAt: null,
      },
      {
        id: 'transfer_in',
        name: 'Transfer',
        glyph: '🔁',
        direction: 'income',
        order: 11,
        archivedAt: null,
      },
    ],
    amounts: [
      {
        id: 'a1',
        categoryId: 'food',
        accountId: 'cash',
        direction: 'expense',
        value: 1999,
        when: { kind: 'day', date: '2028-02-29' },
        note: 'quote " and, comma\nnewline',
        createdAt: '2028-02-29T10:00:00.000Z',
      },
      {
        id: 'a2',
        categoryId: 'salary',
        accountId: 'online',
        direction: 'income',
        value: 999_999_999_999,
        when: { kind: 'month', year: 2026, month: 11 },
        note: 'Еда',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 't_out',
        categoryId: 'transfer_out',
        accountId: 'online',
        direction: 'expense',
        value: 500,
        when: { kind: 'day', date: '2026-12-31' },
        note: '',
        createdAt: '2026-12-31T10:00:00.000Z',
        transferId: 'trf_1',
      },
      {
        id: 't_in',
        categoryId: 'transfer_in',
        accountId: 'acc_x',
        direction: 'income',
        value: 500,
        when: { kind: 'day', date: '2026-12-31' },
        note: '',
        createdAt: '2026-12-31T10:00:00.000Z',
        transferId: 'trf_1',
      },
    ],
    scale: 2,
    budgets: [{ categoryId: 'food', monthly: 80_000, alerts: true }],
    budgetAlertsFired: ['food:2026-12:80'],
    recurring: [
      {
        id: 'rec_1',
        name: 'Rent',
        categoryId: 'food',
        accountId: 'cash',
        direction: 'expense',
        value: 150_000,
        schedule: { kind: 'monthly', day: 31 },
        wholeMonth: true,
        startsOn: '2026-01-31',
        note: '',
        handled: {
          'M:2026-02': { status: 'paid', date: '2026-02-28', amountId: 'amt_rec_rec_1_M2026-02' },
        },
        createdAt: '2026-01-31T00:00:00.000Z',
      },
    ],
    goals: [
      {
        id: 'goal_1',
        name: 'Car',
        glyph: '🚗',
        target: 650_000,
        by: '2027-03-31',
        accountId: 'acc_x',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });

function moneyOf(state: MoneyValue): MoneyValue {
  return sanitizeMoney(state);
}

beforeEach(async () => {
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
  useMoney
    .getState()
    .importMoney({ accounts: seedAccounts, categories: seedCategories, amounts: [] });
  useAi.setState(sanitizeAi({}));
  await AsyncStorage.clear();
});

describe('a full log round-trips through a backup', () => {
  it('comes back exactly as it went out', () => {
    const log = fullLog();
    useMoney.getState().importMoney(log);
    useSettings.getState().importSettings({ ...DEFAULT_SETTINGS, currencyCode: 'USD' });

    const text = exportBackupText(new Date('2026-12-31T12:00:00.000Z'));

    // Wipe, then restore from the text alone.
    useMoney
      .getState()
      .importMoney({ accounts: seedAccounts, categories: seedCategories, amounts: [] });
    useSettings.getState().importSettings(DEFAULT_SETTINGS);
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.counts.amounts).toBe(4);
    const applied = applyBackup(parsed.envelope);

    expect(applied.amounts).toBe(4);
    expect(moneyOf(useMoney.getState())).toEqual(log);
    expect(useSettings.getState().currencyCode).toBe('USD');
  });

  it('is idempotent: restoring the same file twice changes nothing', () => {
    useMoney.getState().importMoney(fullLog());
    const text = exportBackupText();
    const once = parseBackup(text);
    if (!once.ok) throw new Error(once.error);
    applyBackup(once.envelope);
    const first = moneyOf(useMoney.getState());
    applyBackup(once.envelope);
    expect(moneyOf(useMoney.getState())).toEqual(first);
  });

  it('a backup from before cents restores as whole units, whatever the phone held', () => {
    useMoney.getState().importMoney(fullLog());
    expect(useMoney.getState().scale).toBe(2);
    const legacy = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 1,
      money: { categories: seedCategories, amounts: [] },
    });
    const parsed = parseBackup(legacy);
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().scale).toBeUndefined();
    expect(useMoney.getState().budgets).toBeUndefined();
    expect(useMoney.getState().goals).toBeUndefined();
  });
});

describe('a malformed backup is refused before it can replace the log', () => {
  for (const [label, money] of [
    ['a string', '"lots of money"'],
    ['a number', '42'],
    ['a boolean', 'true'],
    ['an array', '[]'],
  ] as const) {
    it(`money as ${label}`, () => {
      const parsed = parseBackup(
        `{"format":"workout-tracker-backup","version":2,"money":${money}}`,
      );
      expect(parsed.ok).toBe(false);
    });
  }

  it('truncated JSON, an array file and a newer format are each a sentence, not a throw', () => {
    for (const text of ['{"money": {"amounts": [', '[]', '', 'null']) {
      const parsed = parseBackup(text);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.error.length).toBeGreaterThan(0);
    }
    const newer = parseBackup(JSON.stringify({ version: 99, money: { amounts: [] } }));
    expect(newer.ok).toBe(false);
  });

  it('junk rows inside a real log are dropped one by one, the good ones kept', () => {
    const parsed = parseBackup(
      JSON.stringify({
        money: {
          categories: seedCategories,
          amounts: [
            null,
            'a1',
            {
              id: 'bad_value',
              categoryId: 'food',
              value: 'lots',
              when: { kind: 'day', date: '2026-10-01' },
            },
            {
              id: 'bad_when',
              categoryId: 'food',
              value: 5,
              when: { kind: 'month', year: 2026, month: 12 },
            },
            {
              id: 'bad_cat',
              categoryId: 'nope',
              value: 5,
              when: { kind: 'day', date: '2026-10-01' },
            },
            {
              id: 'neg',
              categoryId: 'food',
              value: -250,
              when: { kind: 'day', date: '2026-10-01' },
            },
          ],
          budgets: 'all of them',
          recurring: { id: 'not a list' },
          goals: [null],
          scale: 7,
        },
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    const state = useMoney.getState();
    expect(state.amounts.map((a) => [a.id, a.value, a.direction])).toEqual([
      ['neg', 250, 'expense'],
    ]);
    expect(state.scale).toBeUndefined();
    expect(state.budgets).toBeUndefined();
    expect(state.recurring).toBeUndefined();
    expect(state.goals).toBeUndefined();
    expect(state.accounts.map((a) => a.id)).toEqual(['cash', 'online']);
  });

  it('half a transfer is restored as a plain amount, so a delete cannot reach further', () => {
    const parsed = parseBackup(
      JSON.stringify({
        money: {
          categories: seedCategories,
          amounts: [
            {
              id: 'half',
              categoryId: 'food',
              direction: 'expense',
              value: 5,
              when: { kind: 'day', date: '2026-10-01' },
              transferId: 'trf_lost',
            },
          ],
        },
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().amounts[0].transferId).toBeUndefined();
  });
});

describe('persisted-store migrations', () => {
  it('a version 2 log with plans rehydrates whole into version 3', async () => {
    const log = fullLog();
    await AsyncStorage.setItem('money', JSON.stringify({ version: 2, state: log }));
    await useMoney.persist.rehydrate();
    expect(moneyOf(useMoney.getState())).toEqual(log);
  });

  it('a version 3 log written by this build reads back as itself', async () => {
    const log = fullLog();
    useMoney.getState().importMoney(log);
    // Let the write land, then reset the in-memory store and read the disk.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const stored = JSON.parse((await AsyncStorage.getItem('money')) ?? 'null');
    expect(stored.version).toBe(3);
    useMoney.setState({ amounts: [], categories: [] });
    await AsyncStorage.setItem('money', JSON.stringify(stored));
    await useMoney.persist.rehydrate();
    expect(moneyOf(useMoney.getState())).toEqual(log);
  });

  it('a blob with junk in it rehydrates to a usable log, never to no categories', async () => {
    await AsyncStorage.setItem(
      'money',
      JSON.stringify({ version: 3, state: { accounts: 'x', categories: null, amounts: {} } }),
    );
    await useMoney.persist.rehydrate();
    const state = useMoney.getState();
    expect(state.accounts.length).toBeGreaterThan(0);
    expect(Array.isArray(state.categories)).toBe(true);
    expect(state.amounts).toEqual([]);
  });
});

describe('applyBackup guards the log on its own', () => {
  it('throws on a money that is not an object, and the log stays', () => {
    useMoney.getState().importMoney(fullLog());
    const before = moneyOf(useMoney.getState());
    for (const money of ['x', 5, [], true]) {
      expect(() => applyBackup({ settings: {}, money })).toThrow();
    }
    expect(moneyOf(useMoney.getState())).toEqual(before);
  });
});
