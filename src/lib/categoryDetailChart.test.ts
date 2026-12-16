import { describe, expect, it } from 'vitest';

import { amountDateLabel, barLayout, categoryMonthTotals, shortMonth } from './categoryDetailChart';
import type { Amount } from './money';

/**
 * The category screen's bars must add up to what the screen's total says: one
 * account, one direction, day amounts and whole-month ones alike, six months
 * ending at the window's month — across a year boundary too.
 */

let seq = 0;
function row(when: Amount['when'], value: number, over: Partial<Amount> = {}): Amount {
  seq += 1;
  return {
    id: `a${seq}`,
    categoryId: 'transport',
    accountId: 'cash',
    direction: 'expense',
    value,
    when,
    note: '',
    createdAt: `2026-01-01T00:00:0${seq % 10}Z`,
    ...over,
  };
}
const day = (date: string): Amount['when'] => ({ kind: 'day', date });
const filter = { categoryId: 'transport', accountId: 'cash', direction: 'expense' as const };

describe('categoryMonthTotals', () => {
  it('six months, oldest first, ending at the given month — across New Year', () => {
    const months = categoryMonthTotals([], filter, 2027, 1).map((m) => [m.year, m.month]);
    expect(months).toEqual([
      [2026, 8],
      [2026, 9],
      [2026, 10],
      [2026, 11],
      [2027, 0],
      [2027, 1],
    ]);
  });

  it('counts day and whole-month amounts in their month', () => {
    const totals = categoryMonthTotals(
      [
        row(day('2026-12-12'), 400),
        row({ kind: 'month', year: 2026, month: 11 }, 6000),
        row(day('2026-11-30'), 1000),
      ],
      filter,
      2026,
      11,
    );
    expect(totals[5]).toEqual({ year: 2026, month: 11, total: 6400 });
    expect(totals[4].total).toBe(1000);
  });

  it('ignores other accounts, categories and the other direction', () => {
    const totals = categoryMonthTotals(
      [
        row(day('2026-12-02'), 100),
        row(day('2026-12-02'), 200, { accountId: 'card' }),
        row(day('2026-12-02'), 300, { categoryId: 'food' }),
        row(day('2026-12-02'), 400, { direction: 'income' }),
      ],
      filter,
      2026,
      11,
    );
    expect(totals[5].total).toBe(100);
  });
});

describe('barLayout', () => {
  it('the largest month fills the plot, an empty one is a stub on the floor', () => {
    const rects = barLayout([0, 50, 100], 300, 60);
    expect(rects).toHaveLength(3);
    expect(rects[2]).toMatchObject({ y: 0, height: 60 });
    expect(rects[1].height).toBeCloseTo(30);
    expect(rects[0].height).toBe(3);
    expect(rects[0].y).toBe(57);
  });

  it('bars are centred in equal columns and never wider than the column allows', () => {
    const rects = barLayout([1, 1, 1, 1, 1, 1], 120, 40);
    expect(rects[0].width).toBeCloseTo(14);
    expect(rects[1].x - rects[0].x).toBeCloseTo(20);
    expect(rects[0].x).toBeCloseTo(3);
  });

  it('nothing to draw without room', () => {
    expect(barLayout([1, 2], 0, 40)).toEqual([]);
    expect(barLayout([], 300, 40)).toEqual([]);
  });

  it('all-zero months are all stubs, not a division by zero', () => {
    expect(barLayout([0, 0], 100, 40).map((r) => r.height)).toEqual([3, 3]);
  });
});

describe('amountDateLabel', () => {
  it('a day is "12 Dec"', () => {
    expect(amountDateLabel({ when: day('2026-12-12') }, true)).toBe('12 Dec');
  });
  it('a whole month says which only when the window is longer than a month', () => {
    const when = { kind: 'month', year: 2026, month: 11 } as const;
    expect(amountDateLabel({ when }, true)).toBe('All month');
    expect(amountDateLabel({ when }, false)).toBe('All Dec');
  });
  it('shortMonth', () => {
    expect(shortMonth(6)).toBe('Jul');
  });
});
