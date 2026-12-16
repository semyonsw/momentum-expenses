/**
 * The Budgets screen's words and sums (3.1) — what the summary card and each
 * category row say, as pure functions over `BudgetStatus`.
 *
 * The month's verdict lives in `budgets.ts` (`budgetStatus`, the alert rules);
 * this file only turns a list of verdicts into the screen's lines:
 *
 *   Spent 29,700                    Budgeted 97,000 AMD
 *   ▕████████┃──────────────────▏
 *   67,300 left            ┃ Today, 52% of the month
 *
 * THE SUMMARY ADDS ONLY BUDGETED CATEGORIES. Spending in a category with no
 * figure has no line to be measured against, and counting it would make the
 * total bar read "over" for money nobody planned. Those categories still show
 * their spend, on their own row, beside `Set budget`.
 *
 * Rows say the figure WITHOUT the currency (`65,800 left`) — the summary's
 * `Budgeted … AMD` names it once for the whole screen, as the mockup does.
 * "Ahead of the month" moves from the corner to the line under the bar: the
 * corner is always the money, and coral stays for past 100% only.
 */

import { describeBudgetMonth, type BudgetStatus } from './budgets';
import { t, type Language } from './i18n';
import { formatValue } from './money';

export interface BudgetTotals {
  /** Spent this month across the budgeted categories. */
  spent: number;
  /** The sum of their monthly figures. */
  limit: number;
  /** spent / limit, unclamped; 0 with no budget. */
  fraction: number;
  over: boolean;
  left: number;
  overBy: number;
  /** How many budgets went into it. */
  count: number;
}

export function budgetTotals(statuses: readonly BudgetStatus[]): BudgetTotals {
  let spent = 0;
  let limit = 0;
  for (const status of statuses) {
    spent += status.spent;
    limit += status.limit;
  }
  return {
    spent,
    limit,
    fraction: limit > 0 ? spent / limit : 0,
    over: spent > limit,
    left: Math.max(0, limit - spent),
    overBy: Math.max(0, spent - limit),
    count: statuses.length,
  };
}

/** `65,800 left` / `200 over` — the corner of a row, or the summary's foot. */
export function budgetLeftNote(
  totals: Pick<BudgetStatus, 'over' | 'left' | 'overBy'>,
  scale: number,
  lang: Language = 'en',
): string {
  return totals.over
    ? t('{amount} over', lang, { amount: formatValue(totals.overBy, scale) })
    : t('{amount} left', lang, { amount: formatValue(totals.left, scale) });
}

/** `14,200 of 80,000`, and `· ahead of the month` when spending runs ahead. */
export function budgetRowDetail(
  status: BudgetStatus,
  scale: number,
  lang: Language = 'en',
): string {
  const base = t('{spent} of {limit}', lang, {
    spent: formatValue(status.spent, scale),
    limit: formatValue(status.limit, scale),
  });
  return status.ahead ? `${base} · ${t('ahead of the month', lang)}` : base;
}

/** `No budget · 4,110 spent`, or just `No budget` for a quiet month. */
export function noBudgetDetail(spent: number, scale: number, lang: Language = 'en'): string {
  return spent > 0
    ? `${t('No budget', lang)} · ${t('{amount} spent', lang, { amount: formatValue(spent, scale) })}`
    : t('No budget', lang);
}

/** `Today, 52% of the month` — the tick's legend. */
export function monthTickLabel(elapsed: number, lang: Language = 'en'): string {
  const percent = Math.round(Math.max(0, Math.min(1, elapsed)) * 100);
  return t('Today, {percent}% of the month', lang, { percent });
}

/** `December · day 16 of 31` — the header's subtitle (the sentence's full stop dropped). */
export function budgetMonthSubtitle(
  year: number,
  month: number,
  today: string,
  lang: Language = 'en',
): string {
  return describeBudgetMonth(year, month, today, lang).replace(/\.$/, '');
}

/**
 * Budgeted categories first, then the rest — each group in the grid's order.
 * The list reads as "how am I doing" before "what else could have a budget".
 */
export function orderBudgetRows<T extends { status: unknown }>(rows: readonly T[]): T[] {
  return [...rows.filter((row) => row.status != null), ...rows.filter((row) => row.status == null)];
}

/**
 * Where `Set a budget` starts: the first category with no budget, else the
 * first category at all (the sheet's picker can move it), else none.
 */
export function firstBudgetTarget<T extends { status: unknown; id: string }>(
  rows: readonly T[],
): string | null {
  return (rows.find((row) => row.status == null) ?? rows[0])?.id ?? null;
}
