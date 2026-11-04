/**
 * Insights (X2): what the money log says that no single month's total does.
 *
 *   You spend 34% more a day on weekends than on weekdays.
 *   Weekends   ████████████████████░░░  4,200 AMD a day
 *   Weekdays   ███████████████░░░░░░░░  3,130 AMD a day
 *   based on 52 weekend days and 130 weekdays
 *
 * ── ONE COMPARISON ────────────────────────────────────────────────────────
 *
 * Spending per day on weekends vs weekdays. Momentum compared its three logs
 * with each other — tasks on training days, spending on training days — and
 * this is the one comparison that lives inside the money log alone, so it is
 * the one this app keeps. The shape (a list of insights, each a pair of groups)
 * is kept too, so a second comparison is a new case rather than a new screen.
 *
 * Rejected for now: per-category spending (one category splits a small sample
 * again).
 *
 * ── WHEN ONE IS SHOWN (the honesty rules) ──────────────────────────────────
 *
 *  • A MINIMUM SAMPLE in EACH group: 14 days. Below that a difference is mostly
 *    which Tuesday it was.
 *  • A MINIMUM EFFECT: 20% relative, measured against weekdays. Smaller gaps are
 *    true, but they are not worth a card.
 *  • ONLY WHILE THE LOG EXISTED. A day before the first amount is not a day of
 *    zero spending; the comparison starts at the log's first day.
 *  • THE WINDOW is the last 26 weeks (182 days) ending YESTERDAY — today is not
 *    over.
 *  • SPENDING is the money calendar's `isSpending` on day amounts: transfers,
 *    incomes and whole-month amounts (rent belongs to no single day) are out. A
 *    day with nothing spent is a real 0 while the money log exists.
 *  • NO DIVISION BY ZERO: weekdays that spent nothing at all have no relative
 *    figure, so no card.
 *
 * Correlation, not cause — the screen says so above the cards, and every card
 * states its sample under its bars.
 */

import { parseDay, shiftDay, weekdayIndex } from './days';
import { plural, t, type Language } from './i18n';
import { formatMoney, type Amount } from './money';
import { isSpending } from './moneyCalendar';

export const INSIGHT_WINDOW_DAYS = 182;
export const MIN_DAYS_PER_GROUP = 14;
/** Relative difference against the comparison group. */
export const MIN_RELATIVE = 0.2;

export type InsightId = 'spendOnWeekends';

export interface InsightGroup {
  /** Average per day, in the log's stored units. */
  value: number;
  /** Days. */
  n: number;
}

export interface Insight {
  id: InsightId;
  /** The subject group: weekends. */
  a: InsightGroup;
  /** The comparison group: weekdays. */
  b: InsightGroup;
  direction: 'more' | 'less';
  /** Whole percent of `b`. */
  effect: number;
}

export interface InsightsInput {
  today: string;
  amounts: readonly Amount[];
}

/* ------------------------------------------------------------------ */

interface SpendTally {
  total: number;
  n: number;
}

function moneyComparison(id: InsightId, a: SpendTally, b: SpendTally): Insight | null {
  if (a.n < MIN_DAYS_PER_GROUP || b.n < MIN_DAYS_PER_GROUP) return null;
  const avgA = a.total / a.n;
  const avgB = b.total / b.n;
  // The comparison group is the denominator: nothing spent there, no relative figure.
  if (!(avgB > 0)) return null;
  const relative = (avgA - avgB) / avgB;
  const effect = Math.round(Math.abs(relative) * 100);
  if (Math.abs(relative) < MIN_RELATIVE) return null;
  return {
    id,
    a: { value: Math.round(avgA), n: a.n },
    b: { value: Math.round(avgB), n: b.n },
    direction: relative > 0 ? 'more' : 'less',
    effect,
  };
}

/** The comparisons that pass both thresholds. Empty when nothing does — the empty state. */
export function insights(input: InsightsInput): Insight[] {
  const last = shiftDay(input.today, -1);
  const windowStart = shiftDay(input.today, -INSIGHT_WINDOW_DAYS);

  // Spending per day, and when the money log began (any day amount at all).
  const spent = new Map<string, number>();
  let firstMoney: string | null = null;
  for (const amount of input.amounts) {
    if (amount.when.kind !== 'day' || !parseDay(amount.when.date)) continue;
    const day = amount.when.date;
    if (firstMoney === null || day < firstMoney) firstMoney = day;
    if (isSpending(amount)) spent.set(day, (spent.get(day) ?? 0) + amount.value);
  }
  if (firstMoney === null) return [];

  const out: Insight[] = [];
  const from = firstMoney > windowStart ? firstMoney : windowStart;
  const weekend: SpendTally = { total: 0, n: 0 };
  const weekday: SpendTally = { total: 0, n: 0 };
  for (let day = from; day <= last; day = shiftDay(day, 1)) {
    const date = parseDay(day);
    if (!date) continue;
    const group = weekdayIndex(date) >= 5 ? weekend : weekday;
    group.total += spent.get(day) ?? 0;
    group.n += 1;
  }
  const found = moneyComparison('spendOnWeekends', weekend, weekday);
  if (found) out.push(found);
  return out;
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export interface InsightCard {
  title: string;
  aLabel: string;
  bLabel: string;
  aText: string;
  bText: string;
  /** 0–1 bar widths, against the larger of the two. */
  aBar: number;
  bBar: number;
  /** "based on 52 weekend days and 130 weekdays" */
  sample: string;
}

/** A counted noun in both languages: "52 weekend days" / "52 выходных дня". */
function counted(n: number, lang: Language, one: string, many: string, ruFew: string): string {
  return t(plural(n, lang, { one, few: ruFew, many }), lang, { n });
}

const weekendDays = (n: number, lang: Language) =>
  counted(n, lang, '{n} weekend day', '{n} weekend days', '{n} выходных дня');
const weekdays = (n: number, lang: Language) =>
  counted(n, lang, '{n} weekday', '{n} weekdays', '{n} будних дня');

export function describeInsight(
  insight: Insight,
  money: { currency: string; scale: number },
  lang: Language = 'en',
): InsightCard {
  const more = insight.direction === 'more';
  const cash = (v: number) => formatMoney(v, money.currency, money.scale);
  const max = Math.max(insight.a.value, insight.b.value);
  const vars = { a: cash(insight.a.value), b: cash(insight.b.value), effect: insight.effect };
  return {
    title: more
      ? t('You spend {effect}% more a day on weekends than on weekdays.', lang, vars)
      : t('You spend {effect}% less a day on weekends than on weekdays.', lang, vars),
    aLabel: t('Weekends', lang),
    bLabel: t('Weekdays', lang),
    aText: t('{amount} a day', lang, { amount: vars.a }),
    bText: t('{amount} a day', lang, { amount: vars.b }),
    aBar: max > 0 ? insight.a.value / max : 0,
    bBar: max > 0 ? insight.b.value / max : 0,
    sample: t('based on {a} and {b}', lang, {
      a: weekendDays(insight.a.n, lang),
      b: weekdays(insight.b.n, lang),
    }),
  };
}
