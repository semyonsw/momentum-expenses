import { describe, expect, it } from 'vitest';

import type { MoneyAccount, MoneyCategory } from './money';
import { quickAddTarget, quickCategoryId } from './quickCategory';

/** The round + in Finance opens on Food — and on something sensible without it. */

const row = (id: string, name: string, archivedAt: string | null = null) => ({
  id,
  name,
  archivedAt,
});

describe('quickCategoryId', () => {
  it('picks the food category wherever it sits', () => {
    expect(quickCategoryId([row('a', 'Transport'), row('b', '🍎 Food')])).toBe('b');
  });

  it('matches the Russian names, in any case', () => {
    expect(quickCategoryId([row('a', 'Транспорт'), row('b', 'Еда')])).toBe('b');
    expect(quickCategoryId([row('a', 'Дом'), row('b', 'Продукты')])).toBe('b');
  });

  it('skips an archived food category', () => {
    expect(quickCategoryId([row('a', 'Food', '2026-01-01'), row('b', 'Home')])).toBe('b');
  });

  it('falls back to the first live category', () => {
    expect(quickCategoryId([row('a', 'Old', '2026-01-01'), row('b', 'Home')])).toBe('b');
  });

  it('is null with nothing to pick', () => {
    expect(quickCategoryId([])).toBeNull();
    expect(quickCategoryId([row('a', 'Food', '2026-01-01')])).toBeNull();
  });
});

/** The nav bar's `Add` (3.1) must open the keypad exactly where the old round + did. */
describe('quickAddTarget', () => {
  const account = (id: string, archivedAt: string | null = null): MoneyAccount => ({
    id,
    name: id,
    glyph: '💵',
    order: 0,
    opening: 0,
    archivedAt,
  });
  const category = (
    id: string,
    name: string,
    direction: 'expense' | 'income',
    archivedAt: string | null = null,
  ): MoneyCategory => ({ id, name, glyph: '🍎', direction, order: 0, archivedAt });
  const categories = [
    category('transfer_out', 'Transfer', 'expense'),
    category('home', 'Home', 'expense'),
    category('food', 'Food', 'expense'),
    category('salary', 'Salary', 'income'),
  ];
  const window = {
    accountId: 'online',
    interval: 'day' as const,
    anchor: '2026-12-10',
    direction: 'expense' as const,
  };

  it('opens on the window’s account, direction and day, on Food', () => {
    expect(
      quickAddTarget(window, [account('cash'), account('online')], categories, '2026-12-16'),
    ).toEqual({ categoryId: 'food', accountId: 'online', direction: 'expense', day: '2026-12-10' });
  });

  it('falls back to the first live account when the window’s is archived or unset', () => {
    const accounts = [account('old', '2026-01-01'), account('cash'), account('online', 'x')];
    expect(quickAddTarget(window, accounts, categories, '2026-12-16')?.accountId).toBe('cash');
    expect(
      quickAddTarget({ ...window, accountId: null }, accounts, categories, '2026-12-16')?.accountId,
    ).toBe('cash');
  });

  it('never opens a plain amount on Transfer, and follows the direction', () => {
    const income = quickAddTarget(
      { ...window, direction: 'income' },
      [account('cash')],
      categories,
      '2026-12-16',
    );
    expect(income?.categoryId).toBe('salary');
    expect(
      quickAddTarget(window, [account('cash')], categories.slice(0, 1), '2026-12-16')?.categoryId,
    ).toBeNull();
  });

  it('lands on today inside the current month, and on the anchor outside it', () => {
    const month = { ...window, interval: 'month' as const, anchor: '2026-12-01' };
    expect(quickAddTarget(month, [account('cash')], categories, '2026-12-16')?.day).toBe(
      '2026-12-16',
    );
    expect(
      quickAddTarget(
        { ...month, anchor: '2026-03-01' },
        [account('cash')],
        categories,
        '2026-12-16',
      )?.day,
    ).toBe('2026-03-01');
  });

  it('is null with no account at all', () => {
    expect(quickAddTarget(window, [], categories, '2026-12-16')).toBeNull();
  });
});
