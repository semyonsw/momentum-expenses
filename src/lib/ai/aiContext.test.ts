import { describe, expect, it } from 'vitest';

import { buildExpensesContext } from './aiContext';
import type { Amount, MoneyAccount, MoneyCategory } from '../money';

/**
 * The context builder. Held to four promises: it stays under the cap, it reads
 * the log the way every other screen reads it (a whole-month amount has no day),
 * it says how much it read, and it never ships the whole database.
 */

describe('the expenses context', () => {
  const categories: MoneyCategory[] = [
    { id: 'food', name: 'Food', glyph: '🍞', direction: 'expense', order: 0, archivedAt: null },
    { id: 'home', name: 'Home', glyph: '🏠', direction: 'expense', order: 1, archivedAt: null },
  ];
  const accounts: MoneyAccount[] = [
    { id: 'cash', name: 'Cash', glyph: '💵', order: 0, opening: 1000, archivedAt: null },
  ];
  const amount = (id: string, over: Partial<Amount>): Amount => ({
    id,
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value: 100,
    when: { kind: 'day', date: '2026-09-03' },
    note: '',
    createdAt: '2026-09-03T10:00:00Z',
    ...over,
  });
  const amounts = [
    amount('a', {}),
    amount('b', { value: 250, when: { kind: 'day', date: '2026-08-15' } }),
    amount('rent', {
      categoryId: 'home',
      value: 5000,
      when: { kind: 'month', year: 2026, month: 8 },
    }),
    amount('pay', { direction: 'income', value: 9000, when: { kind: 'day', date: '2026-09-01' } }),
  ];
  const built = buildExpensesContext({
    amounts,
    categories,
    accounts,
    currency: '֏',
    today: '2026-09-27',
    lang: 'en',
  });
  const json = JSON.parse(built.json);

  it('keeps the currency label exactly as typed', () => {
    expect(json.currency).toBe('֏');
  });

  it('says nothing about units for a whole-unit log — the context is what it was', () => {
    expect(json.valueUnit).toBeUndefined();
    const zero = JSON.parse(
      buildExpensesContext({
        amounts,
        categories,
        accounts,
        currency: 'AMD',
        scale: 0,
        today: '2026-09-27',
        lang: 'en',
      }).json,
    );
    expect(zero.valueUnit).toBeUndefined();
  });

  it('tells the model how to read a log kept in cents, without changing a figure (U25)', () => {
    const cents = JSON.parse(
      buildExpensesContext({
        amounts,
        categories,
        accounts,
        currency: 'USD',
        scale: 2,
        today: '2026-09-27',
        lang: 'en',
      }).json,
    );
    expect(cents.valueUnit).toContain('1/100 USD');
    expect(cents.valueUnit).toContain('1250 means 12.50 USD');
    const september = cents.months.find((m: { month: string }) => m.month === '2026-09');
    expect(september.spent).toBe(5100);
  });

  it('puts a whole-month amount in its month, named, and on no day', () => {
    const september = json.months.find((m: { month: string }) => m.month === '2026-09');
    expect(september.spent).toBe(5100);
    expect(september.income).toBe(9000);
    expect(september.wholeMonthAmounts).toEqual(['expense Home 5000']);
    expect(september.byCategory).toEqual({ Food: 100, Home: 5000 });
    // In the ledger the rent is keyed by its month, never by a day.
    expect(json.amounts).toContain('2026-09 (whole month) expense Home 5000');
  });

  it('covers six months, oldest first, and counts the ones with anything in them', () => {
    expect(json.months.map((m: { month: string }) => m.month)).toEqual([
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    expect(built.monthCount).toBe(2);
  });

  it('carries every note in the window, newest first, as one line each', () => {
    const noted = buildExpensesContext({
      amounts: [
        ...amounts,
        amount('n1', { note: 'dinner with Anna', when: { kind: 'day', date: '2026-09-20' } }),
        amount('n2', {
          note: '  weekly   groceries ',
          value: 3200,
          when: { kind: 'day', date: '2026-08-02' },
        }),
        amount('n3', {
          categoryId: 'home',
          note: 'rent, flat on Abovyan',
          value: 5000,
          when: { kind: 'month', year: 2026, month: 7 },
        }),
        // Nine months back: in, because the default window is the whole history.
        amount('old', { note: 'ancient', when: { kind: 'day', date: '2025-12-01' } }),
      ],
      categories,
      accounts,
      currency: '֏',
      today: '2026-09-27',
      lang: 'en',
    });
    const parsed = JSON.parse(noted.json);
    const withNotes = (parsed.amounts as string[]).filter((line) => line.includes(': '));
    expect(withNotes).toEqual([
      '2026-09-20 expense Food 100: dinner with Anna',
      '2026-08-02 expense Food 3200: weekly groceries',
      '2026-08 (whole month) expense Home 5000: rent, flat on Abovyan',
      '2025-12-01 expense Food 100: ancient',
    ]);
    expect(noted.noteCount).toBe(4);
    expect(noted.notes).toEqual(withNotes);
    // Amounts with no note are listed too — every amount, not only the noted ones.
    expect(parsed.amounts.length).toBe(noted.amountCount);
    expect(noted.amountCount).toBeGreaterThan(withNotes.length);
  });

  it('sheds the oldest notes first to stay under the cap', () => {
    const many = Array.from({ length: 400 }, (_, i) =>
      amount(`m${i}`, {
        note: `note number ${i} with a little bit of extra text to take up room`,
        when: { kind: 'day', date: `2026-09-${String((i % 27) + 1).padStart(2, '0')}` },
        createdAt: `2026-09-01T00:00:${String(i % 60).padStart(2, '0')}Z`,
      }),
    );
    const capped = buildExpensesContext({
      amounts: many,
      categories,
      accounts,
      currency: '֏',
      today: '2026-09-27',
      lang: 'en',
      cap: 24_000,
    });
    expect(capped.json.length).toBeLessThanOrEqual(24_000);
    const notes: string[] = JSON.parse(capped.json).amounts;
    expect(notes.length).toBe(capped.noteCount);
    expect(notes.length).toBeGreaterThan(20);
    expect(notes[0].startsWith('2026-09-27')).toBe(true);
  });

  it('counts no notes when nobody wrote one', () => {
    expect(built.notes).toEqual([]);
    expect(built.noteCount).toBe(0);
  });

  it('names each expense category by id, with its budget when one is set', () => {
    const budgeted = JSON.parse(
      buildExpensesContext({
        amounts,
        categories,
        accounts,
        currency: '֏',
        budgets: [{ categoryId: 'food', monthly: 40000 }],
        today: '2026-09-27',
        lang: 'en',
      }).json,
    );
    expect(budgeted.categories.expense).toEqual([
      { id: 'food', name: 'Food', monthlyBudget: 40000 },
      { id: 'home', name: 'Home' },
    ]);
    expect(json.categories.expense).toEqual([
      { id: 'food', name: 'Food' },
      { id: 'home', name: 'Home' },
    ]);
  });

  it('ranks the categories and states each balance with its opening', () => {
    expect(json.topCategories[0]).toEqual({ name: 'Home', total: 5000 });
    expect(json.balances).toEqual([
      { account: 'Cash', balance: 1000 - 5350 + 9000, opening: 1000 },
    ]);
  });
});
