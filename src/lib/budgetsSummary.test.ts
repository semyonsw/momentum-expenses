import { describe, expect, it } from 'vitest';

import type { BudgetStatus } from './budgets';
import {
  budgetLeftNote,
  budgetMonthSubtitle,
  budgetRowDetail,
  budgetTotals,
  firstBudgetTarget,
  monthTickLabel,
  noBudgetDetail,
  orderBudgetRows,
} from './budgetsSummary';

/**
 * The Budgets screen's lines (3.1): the summary adds only budgeted categories,
 * rows say the figure without the currency, coral's "over" is its own word, and
 * `Set a budget` lands on a category that has none before one that has.
 */

function status(spent: number, limit: number, over: Partial<BudgetStatus> = {}): BudgetStatus {
  return {
    categoryId: 'food',
    limit,
    spent,
    fraction: limit > 0 ? spent / limit : 0,
    over: spent > limit,
    left: Math.max(0, limit - spent),
    overBy: Math.max(0, spent - limit),
    ahead: false,
    ...over,
  };
}

describe('budgetTotals', () => {
  it('adds spent and budgeted across the budgets', () => {
    const totals = budgetTotals([status(14200, 80000), status(10300, 12000), status(5200, 5000)]);
    expect(totals).toMatchObject({
      spent: 29700,
      limit: 97000,
      left: 67300,
      over: false,
      count: 3,
    });
    expect(totals.fraction).toBeCloseTo(29700 / 97000);
  });

  it('is over only when the sum is, not when one category is', () => {
    expect(budgetTotals([status(5200, 5000), status(0, 80000)]).over).toBe(false);
    expect(budgetTotals([status(9000, 5000)])).toMatchObject({ over: true, overBy: 4000, left: 0 });
  });

  it('is empty, not NaN, with no budgets', () => {
    expect(budgetTotals([])).toMatchObject({
      spent: 0,
      limit: 0,
      fraction: 0,
      over: false,
      count: 0,
    });
  });
});

describe('row words', () => {
  it('says left or over, without the currency', () => {
    expect(budgetLeftNote(status(14200, 80000), 0)).toBe('65,800 left');
    expect(budgetLeftNote(status(5200, 5000), 0)).toBe('200 over');
  });

  it('keeps the log scale', () => {
    expect(budgetLeftNote(status(1050, 5000), 2)).toBe('39.50 left');
  });

  it('says spent of budget, and when spending runs ahead of the month', () => {
    expect(budgetRowDetail(status(14200, 80000), 0)).toBe('14,200 of 80,000');
    expect(budgetRowDetail(status(60000, 80000, { ahead: true }), 0)).toBe(
      '60,000 of 80,000 · ahead of the month',
    );
  });

  it('a category with no budget says so, and what it spent if anything', () => {
    expect(noBudgetDetail(4110, 0)).toBe('No budget · 4,110 spent');
    expect(noBudgetDetail(0, 0)).toBe('No budget');
  });
});

describe('the month', () => {
  it('labels the tick in whole percent, clamped', () => {
    expect(monthTickLabel(16 / 31)).toBe('Today, 52% of the month');
    expect(monthTickLabel(1.2)).toBe('Today, 100% of the month');
  });

  it('subtitles the header without a full stop', () => {
    expect(budgetMonthSubtitle(2026, 11, '2026-12-16')).toBe('December · day 16 of 31');
  });
});

describe('order and the primary button', () => {
  const rows = [
    { id: 'food', status: status(1, 2) },
    { id: 'me', status: null },
    { id: 'fun', status: status(1, 2) },
    { id: 'health', status: null },
  ];

  it('lists budgeted categories first, each group in the grid order', () => {
    expect(orderBudgetRows(rows).map((row) => row.id)).toEqual(['food', 'fun', 'me', 'health']);
  });

  it('starts on the first category without a budget', () => {
    expect(firstBudgetTarget(rows)).toBe('me');
  });

  it('falls back to the first category, then to none', () => {
    expect(firstBudgetTarget([{ id: 'food', status: status(1, 2) }])).toBe('food');
    expect(firstBudgetTarget([])).toBeNull();
  });
});
