/**
 * The Finance home's own arithmetic (3.1): the month's change under the balance,
 * the "Where it went" rows, and the stacked share bar over them.
 *
 * Pure, so the screen is composition and these are tested without a renderer.
 * None of it reads the clock or the stores — the screen passes `today`, the
 * account's amounts and the budgets it already computes.
 *
 * ── THE CHANGE IS THE CALENDAR MONTH'S, NOT THE WINDOW'S ──────────────────
 *
 * The balance is all-time and does not move with the window (see the screen's
 * header), so the line under it cannot either: `+7,230 this month` is this
 * account's incomes less its expenses dated in TODAY's month, transfers
 * included — a transfer out is money that left this pocket. Setting the balance
 * by hand moves `opening`, which has no day, so it is in no month and not here.
 * A month with nothing logged says nothing (`null`) rather than `+0`.
 *
 * ── A ROW'S BAR IS ITS BUDGET WHEN IT HAS ONE ─────────────────────────────
 *
 * Budgeted: spent against the figure, with the month-elapsed tick, coral only
 * past 100%, and the note in words (`70,640 left` / `200 over`). Otherwise the
 * bar is the category's share of the direction's total and the note says the
 * percentage (`36% of spent`). The notes drop the currency code: they sit in a
 * 92 dp column beside the bar on a 360 dp phone, and the row's own figure and
 * the balance above already say what the unit is.
 *
 * The rows keep the user's category ORDER rather than sorting by amount: a list
 * that reshuffles on every month step is a list nobody can find a line in, and a
 * zero keeps its row for the same reason it kept its tile.
 *
 * ── THE THREE COLOURS ─────────────────────────────────────────────────────
 *
 * The share bar draws the three largest categories in the theme's three stops
 * and everything else as one grey remainder; the rows' bars use the same rank,
 * so a colour in the bar points at a row. `rank` is that slot (0–2) or null — a
 * colour is the screen's business, the slot is this file's.
 */

import type { BudgetStatus } from './budgets';
import { t, type Language } from './i18n';
import {
  formatValue,
  inInterval,
  totalsIn,
  type Amount,
  type Direction,
  type MoneyCategory,
} from './money';
import type { ID } from '../types/models';

/** How many categories get their own colour in the share bar. */
export const SHARE_SLOTS = 3;

/** This account's incomes less expenses in today's calendar month; null if none. */
export function monthChange(amounts: readonly Amount[], today: string): number | null {
  if (!amounts.some((amount) => inInterval(amount, 'month', today))) return null;
  const totals = totalsIn(amounts, 'month', today);
  return totals.incomes - totals.expenses;
}

/** `+7,230 this month`, `−2,000 this month`, `No change this month`. */
export function describeMonthChange(net: number, scale = 0, lang: Language = 'en'): string {
  const figure = formatValue(Math.abs(net), scale);
  if (figure === '0') return t('No change this month', lang);
  return t('{sign}{amount} this month', lang, { sign: net > 0 ? '+' : '−', amount: figure });
}

export interface WhereRow {
  id: ID;
  name: string;
  glyph: string;
  total: number;
  /** What the bar fills: budget used (unclamped) or share of the direction's total. */
  fraction: number;
  /** The month-elapsed tick — budgeted rows only. */
  tick: number | null;
  over: boolean;
  /** Short, currency-free: `70,640 left`, `200 over`, `36% of spent`, `Nothing`. */
  note: string;
  noteTone: 'accent' | 'coral' | 'muted';
  /** 0–2 for the three largest totals, else null. See the header. */
  rank: number | null;
  budgeted: boolean;
}

/** Category id → its colour slot, for the `SHARE_SLOTS` largest non-zero totals. */
export function shareRanks(
  categories: readonly Pick<MoneyCategory, 'id'>[],
  totals: Readonly<Record<ID, number>>,
): Map<ID, number> {
  const ranked = categories
    .map((category, index) => ({ id: category.id, index, total: totals[category.id] ?? 0 }))
    .filter((row) => row.total > 0)
    // Stable on ties: the earlier category in the user's order takes the slot.
    .sort((a, b) => b.total - a.total || a.index - b.index)
    .slice(0, SHARE_SLOTS);
  return new Map(ranked.map((row, slot) => [row.id, slot]));
}

export function whereItWent(params: {
  categories: readonly MoneyCategory[];
  totals: Readonly<Record<ID, number>>;
  /** Budgets for the window's month, by category — empty off a day/week/month window. */
  budgets: ReadonlyMap<ID, BudgetStatus>;
  /** How much of that month has passed, 0–1 (`monthElapsed`). */
  elapsed: number;
  direction: Direction;
  scale?: number;
  lang?: Language;
}): WhereRow[] {
  const { categories, totals, budgets, elapsed, direction, scale = 0, lang = 'en' } = params;
  const sum = categories.reduce((acc, category) => acc + (totals[category.id] ?? 0), 0);
  const ranks = shareRanks(categories, totals);
  return categories.map((category) => {
    const total = totals[category.id] ?? 0;
    const budget = budgets.get(category.id) ?? null;
    const base = {
      id: category.id,
      name: category.name,
      glyph: category.glyph,
      total,
      rank: ranks.get(category.id) ?? null,
    };
    if (budget) {
      return {
        ...base,
        fraction: budget.fraction,
        tick: elapsed,
        over: budget.over,
        note: budget.over
          ? t('{amount} over', lang, { amount: formatValue(budget.overBy, scale) })
          : t('{amount} left', lang, { amount: formatValue(budget.left, scale) }),
        noteTone: budget.over ? 'coral' : 'accent',
        budgeted: true,
      };
    }
    const share = sum > 0 ? total / sum : 0;
    return {
      ...base,
      fraction: share,
      tick: null,
      over: false,
      note:
        total > 0
          ? t(direction === 'expense' ? '{percent}% of spent' : '{percent}% of earned', lang, {
              // At least 1%: a real amount that rounds to "0% of spent" reads as nothing.
              percent: Math.max(1, Math.round(share * 100)),
            })
          : t('Nothing', lang),
      noteTone: 'muted',
      budgeted: false,
    };
  });
}

export interface ShareSegment {
  /** A category id, or `rest` for everything outside the top slots. */
  key: string;
  fraction: number;
  rank: number | null;
}

/** The stacked bar: the top `SHARE_SLOTS` rows, then one remainder. Empty at zero. */
export function shareSegments(rows: readonly WhereRow[]): ShareSegment[] {
  const sum = rows.reduce((acc, row) => acc + Math.max(0, row.total), 0);
  if (sum <= 0) return [];
  const top = rows
    .filter((row) => row.rank !== null)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    .map((row) => ({ key: row.id, fraction: row.total / sum, rank: row.rank }));
  const rest = rows
    .filter((row) => row.rank === null)
    .reduce((acc, row) => acc + Math.max(0, row.total), 0);
  return rest > 0 ? [...top, { key: 'rest', fraction: rest / sum, rank: null }] : top;
}
