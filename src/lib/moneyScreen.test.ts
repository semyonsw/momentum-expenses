import { describe, expect, it } from 'vitest';

import type { BudgetStatus } from './budgets';
import type { Amount, MoneyCategory } from './money';
import {
  describeMonthChange,
  monthChange,
  shareRanks,
  shareSegments,
  whereItWent,
} from './moneyScreen';

/**
 * The Finance home (3.1): the month's change under the balance, the "Where it
 * went" rows and the stacked share bar. What has to hold: the change is the
 * calendar month's and says nothing for an empty month; a budgeted row reads its
 * budget in words with the elapsed tick; an unbudgeted one its share; the rows
 * keep the user's order; and the bar's colours point at the three largest rows.
 */

let seq = 0;
function amount(date: string, value: number, over: Partial<Amount> = {}): Amount {
  seq += 1;
  return {
    id: `a${seq}`,
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value,
    when: { kind: 'day', date },
    note: '',
    createdAt: `${date}T10:00:00.000Z`,
    ...over,
  } as Amount;
}

function category(id: string, name = id): MoneyCategory {
  return { id, name, glyph: '•', direction: 'expense', order: 0, archivedAt: null };
}

function status(over: Partial<BudgetStatus>): BudgetStatus {
  return {
    categoryId: 'food',
    limit: 80000,
    spent: 9360,
    fraction: 9360 / 80000,
    over: false,
    left: 70640,
    overBy: 0,
    ahead: false,
    ...over,
  };
}

describe('monthChange', () => {
  it('is incomes less expenses dated in today’s month', () => {
    const log = [
      amount('2026-12-02', 1000),
      amount('2026-12-10', 5000, { direction: 'income' }),
      amount('2026-11-30', 99999),
    ];
    expect(monthChange(log, '2026-12-16')).toBe(4000);
  });

  it('counts a whole-month amount filed for this month', () => {
    const rent = amount('2026-12-01', 3000, { when: { kind: 'month', year: 2026, month: 11 } });
    expect(monthChange([rent], '2026-12-16')).toBe(-3000);
  });

  it('says nothing for a month with nothing logged', () => {
    expect(monthChange([amount('2026-11-03', 10)], '2026-12-16')).toBeNull();
    expect(monthChange([], '2026-12-16')).toBeNull();
  });
});

describe('describeMonthChange', () => {
  it('signs the figure and drops the currency', () => {
    expect(describeMonthChange(7230)).toBe('+7,230 this month');
    expect(describeMonthChange(-2000)).toBe('−2,000 this month');
    expect(describeMonthChange(0)).toBe('No change this month');
  });

  it('respects the log’s scale', () => {
    expect(describeMonthChange(1250, 2)).toBe('+12.50 this month');
  });
});

describe('whereItWent', () => {
  const cats = [category('transport'), category('food'), category('fun'), category('health')];
  const totals = { transport: 10300, food: 9360, fun: 5200, health: 4110 };

  it('keeps the user’s order, zero rows included', () => {
    const rows = whereItWent({
      categories: [...cats, category('gifts')],
      totals,
      budgets: new Map(),
      elapsed: 0.5,
      direction: 'expense',
    });
    expect(rows.map((row) => row.id)).toEqual(['transport', 'food', 'fun', 'health', 'gifts']);
    expect(rows[4]).toMatchObject({ total: 0, note: 'Nothing', fraction: 0, rank: null });
  });

  it('reads a budget in words, with the elapsed tick', () => {
    const rows = whereItWent({
      categories: cats,
      totals,
      budgets: new Map([
        ['food', status({})],
        [
          'fun',
          status({
            categoryId: 'fun',
            limit: 5000,
            spent: 5200,
            fraction: 1.04,
            over: true,
            left: 0,
            overBy: 200,
          }),
        ],
      ]),
      elapsed: 0.52,
      direction: 'expense',
    });
    expect(rows[1]).toMatchObject({
      note: '70,640 left',
      noteTone: 'accent',
      tick: 0.52,
      over: false,
      budgeted: true,
    });
    expect(rows[2]).toMatchObject({
      note: '200 over',
      noteTone: 'coral',
      over: true,
      fraction: 1.04,
    });
  });

  it('reads an unbudgeted row as its share of the side', () => {
    const rows = whereItWent({
      categories: cats,
      totals,
      budgets: new Map(),
      elapsed: 0,
      direction: 'expense',
    });
    expect(rows[0]).toMatchObject({ note: '36% of spent', noteTone: 'muted', tick: null });
    expect(rows[0].fraction).toBeCloseTo(10300 / 28970);
    const income = whereItWent({
      categories: cats,
      totals,
      budgets: new Map(),
      elapsed: 0,
      direction: 'income',
    });
    expect(income[0].note).toBe('36% of earned');
  });

  it('never rounds a real amount down to 0%', () => {
    const rows = whereItWent({
      categories: [category('a'), category('b')],
      totals: { a: 1, b: 100000 },
      budgets: new Map(),
      elapsed: 0,
      direction: 'expense',
    });
    expect(rows[0].note).toBe('1% of spent');
  });
});

describe('shareRanks and shareSegments', () => {
  it('ranks the three largest, ties to the earlier category', () => {
    const ranks = shareRanks([category('a'), category('b'), category('c'), category('d')], {
      a: 5,
      b: 9,
      c: 5,
      d: 5,
    });
    expect([...ranks.entries()]).toEqual([
      ['b', 0],
      ['a', 1],
      ['c', 2],
    ]);
  });

  it('stacks the top three then one remainder, summing to one', () => {
    const rows = whereItWent({
      categories: [category('t'), category('f'), category('e'), category('h'), category('z')],
      totals: { t: 36, f: 32, e: 18, h: 14 },
      budgets: new Map(),
      elapsed: 0,
      direction: 'expense',
    });
    const segments = shareSegments(rows);
    expect(segments.map((s) => [s.key, s.rank])).toEqual([
      ['t', 0],
      ['f', 1],
      ['e', 2],
      ['rest', null],
    ]);
    expect(segments.reduce((sum, s) => sum + s.fraction, 0)).toBeCloseTo(1);
  });

  it('is empty when nothing was recorded', () => {
    const rows = whereItWent({
      categories: [category('a')],
      totals: {},
      budgets: new Map(),
      elapsed: 0,
      direction: 'expense',
    });
    expect(shareSegments(rows)).toEqual([]);
  });
});
