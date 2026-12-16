/**
 * The category screen's six-month bars, and the date column of its list.
 *
 *   ▁▂█▃▆▅      Jul Aug Sep Oct Nov Dec      ← the last bar is the window's month
 *
 * ── WHY SIX MONTHS, ENDING AT THE WINDOW ──────────────────────────────────
 *
 * The screen is the tile the user tapped, opened, so the chart ends on the month
 * that tile was read in rather than on today: reading last March's Transport and
 * seeing a chart of the autumn would be two screens' worth of answers on one.
 * Six is what fits as labelled bars on a 360 dp phone without the month names
 * shrinking below 13 px; a year would be twelve unlabelled slivers.
 *
 * ── ONE ACCOUNT, ONE DIRECTION ────────────────────────────────────────────
 *
 * The same account and direction as the total above it, for the reason the
 * screen's header gives: the figure that was tapped was about Cash, so the bars
 * are about Cash, and a December bar that disagreed with the December total
 * printed over it would make both untrustable. A month counts its day amounts
 * AND its whole-month ones (`inMonth`), the rule every monthly figure uses.
 *
 * Geometry is here too, as plain numbers, so the screen only draws rectangles
 * and a test can check that the tallest bar fills the plot and an empty month
 * still shows a stub.
 */

import { inMonth } from './budgets';
import { monthNames } from './days';
import { t, type Language } from './i18n';
import type { Amount, Direction } from './money';
import type { ID } from '../types/models';

export interface CategoryMonthTotal {
  year: number;
  /** 0-based, as `Date` counts. */
  month: number;
  total: number;
}

/** The months to draw, oldest first, ending at `endYear`/`endMonth`. */
export function categoryMonthTotals(
  amounts: readonly Amount[],
  filter: { categoryId: ID; accountId: ID; direction: Direction },
  endYear: number,
  endMonth: number,
  count = 6,
): CategoryMonthTotal[] {
  const out: CategoryMonthTotal[] = [];
  for (let back = count - 1; back >= 0; back -= 1) {
    const at = new Date(endYear, endMonth - back, 1);
    const year = at.getFullYear();
    const month = at.getMonth();
    let total = 0;
    for (const amount of amounts) {
      if (amount.categoryId !== filter.categoryId) continue;
      if (amount.accountId !== filter.accountId) continue;
      if (amount.direction !== filter.direction) continue;
      if (inMonth(amount, year, month)) total += amount.value;
    }
    out.push({ year, month, total });
  }
  return out;
}

/** `Dec` — the axis label under a bar. */
export function shortMonth(month: number, lang: Language = 'en'): string {
  return (monthNames(lang)[month] ?? '').slice(0, 3);
}

export interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where each bar goes in a `width` × `height` plot: equal columns, each bar
 * `barWidth` wide (narrower when the columns are), centred in its column and
 * standing on the floor. The largest month fills the height; an empty month is
 * a `stub`-tall bar so "nothing" still reads as a month rather than a gap.
 */
export function barLayout(
  totals: readonly number[],
  width: number,
  height: number,
  { barWidth = 30, stub = 3 }: { barWidth?: number; stub?: number } = {},
): BarRect[] {
  if (totals.length === 0 || width <= 0 || height <= 0) return [];
  const column = width / totals.length;
  const bar = Math.max(1, Math.min(barWidth, column * 0.7));
  const max = Math.max(0, ...totals);
  return totals.map((total, index) => {
    const drawn = max > 0 && total > 0 ? Math.max(stub, (total / max) * height) : stub;
    const h = Math.min(height, drawn);
    return { x: index * column + (column - bar) / 2, y: height - h, width: bar, height: h };
  });
}

/**
 * The left column of a list row: `12 Dec` for a day, and for a whole-month
 * amount `All month` when the list is a month (the month is the header's) or
 * `All Dec` when it is a longer window and the month has to be said.
 */
export function amountDateLabel(
  amount: Pick<Amount, 'when'>,
  windowIsMonth: boolean,
  lang: Language = 'en',
): string {
  if (amount.when.kind === 'month') {
    return windowIsMonth
      ? t('All month', lang)
      : t('All {month}', lang, { month: shortMonth(amount.when.month, lang) });
  }
  const [, month, day] = amount.when.date.split('-').map(Number);
  return `${day} ${shortMonth(month - 1, lang)}`;
}
