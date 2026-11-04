/**
 * Achievements (E1, Wave 3, behind the one switch in `lib/engagement.ts`):
 * nine quiet badges for the money log, and the facts they are read off.
 *
 *   First amount         ● Bronze   earned 14 Sep 2026
 *   100 days of logging  ● Silver   earned 2 Mar 2026
 *   Budget kept a year   ┆ locked   7 / 12 months
 *
 * ── A PURE FUNCTION OF THE LOG ────────────────────────────────────────────
 *
 * Nothing here is stored. `logFacts` walks the log once and turns it into dated
 * events (an amount on a day, a month whose budgets held); every badge is a
 * threshold over one of those series, and the day it was earned is the day of
 * the event that crossed it. So:
 *
 *  • RETROACTIVE. Switching the layer on a year in shows a year of badges, each
 *    with the day it was really earned.
 *  • STABLE. The same log always gives the same badges and the same dates —
 *    recomputing on every render cannot move an earned date, because the date
 *    is the log's, not the clock's.
 *  • HONEST ABOUT EDITS. Delete the hundredth amount and "100 amounts" is not
 *    earned until there are a hundred again. Rejected: storing earned badges so
 *    they are "never taken back" — that is a second record of the past that can
 *    disagree with the log, and the log is the one the user can see and edit.
 *    Nothing in the UI ever says a badge was lost: a locked badge is a locked
 *    badge, with its progress.
 *
 * ── THE RULES THE SERIES FOLLOW ───────────────────────────────────────────
 *
 *  • An amount is one the user recorded — transfer halves are a move, not a
 *    record, and are left out. A day of logging is a day with a spending amount
 *    on it (`isSpending`).
 *  • A budget month is a COMPLETE month, with something spent in it, in which
 *    every budget now set held — budgets carry no history, so the current
 *    figures are applied to past months; that is the only reading the data
 *    allows, and it is the one the budgets screen makes.
 *  • A savings goal is reached on the first day, from the day it was set, that
 *    its subsection's balance stood at the target.
 *
 * ── TIERS ─────────────────────────────────────────────────────────────────
 *
 * Bronze, silver and gold are drawn in the THEME's three stops — c3, c2, c1 —
 * not in metal colours (the design's note): a gold badge is the brightest stop
 * of whatever theme is on, so a badge never clashes with the app around it.
 */

import type { Budget } from './budgets';
import { inMonth, monthKey, spentInMonth, daysInMonth } from './budgets';
import { dayKey, formatLongDay, pad } from './days';
import type { SavingsGoal } from './goals';
import { plural, t, term, type Language } from './i18n';
import { formatValue, isTransferCategory, type Amount, type MoneyAccount } from './money';
import { isSpending } from './moneyCalendar';

/* ------------------------------------------------------------------ */
/* The facts                                                           */
/* ------------------------------------------------------------------ */

export interface LogsInput {
  /** `YYYY-MM-DD`. Nothing after it counts. */
  today: string;
  amounts: readonly Amount[];
  budgets?: readonly Budget[];
  goals?: readonly SavingsGoal[];
  accounts?: readonly MoneyAccount[];
}

/** One dated event and its size — 1, for every series here. */
export interface FactPoint {
  day: string;
  value: number;
}

/** Every series a badge or the XP table reads, each OLDEST FIRST. */
export interface LogFacts {
  /** One per recorded amount, transfers out; day = its day (a month amount: the 1st). */
  amounts: FactPoint[];
  /** One per day with something spent on it. */
  spendDays: FactPoint[];
  /** One per complete month every budget held; day = its last day. */
  budgetMonths: FactPoint[];
  /** One per savings goal reached; day = the day it was. */
  goalsReached: FactPoint[];
}

const byDay = (a: FactPoint, b: FactPoint) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

/** The day an amount belongs to: its own, or the 1st of its month. */
function amountDay(amount: Amount): string {
  return amount.when.kind === 'day'
    ? amount.when.date
    : `${monthKey(amount.when.year, amount.when.month)}-01`;
}

export function logFacts(input: LogsInput): LogFacts {
  const { today } = input;
  const recorded = input.amounts.filter(
    (amount) => !isTransferCategory(amount.categoryId) && amountDay(amount) <= today,
  );
  const amounts = recorded.map((amount) => ({ day: amountDay(amount), value: 1 })).sort(byDay);

  const spent = new Set<string>();
  for (const amount of input.amounts) {
    if (amount.when.kind === 'day' && amount.when.date <= today && isSpending(amount)) {
      spent.add(amount.when.date);
    }
  }
  const spendDays = [...spent].sort().map((day) => ({ day, value: 1 }));

  return {
    amounts,
    spendDays,
    budgetMonths: budgetMonths(input.amounts, input.budgets ?? [], today),
    goalsReached: goalsReached(input.amounts, input.goals ?? [], input.accounts ?? [], today),
  };
}

function budgetMonths(
  amounts: readonly Amount[],
  budgets: readonly Budget[],
  today: string,
): FactPoint[] {
  if (budgets.length === 0) return [];
  const spending = amounts.filter((amount) => isSpending(amount));
  if (spending.length === 0) return [];
  const firstDay = spending.map(amountDay).sort()[0];
  let year = Number(firstDay.slice(0, 4));
  let month = Number(firstDay.slice(5, 7)) - 1;
  const thisMonth = today.slice(0, 7);
  const out: FactPoint[] = [];
  // Complete months only: the month `today` is in is still being spent.
  for (let guard = 0; monthKey(year, month) < thisMonth && guard < 1200; guard++) {
    const any = spending.some((amount) => inMonth(amount, year, month));
    const held = budgets.every(
      (budget) => spentInMonth(amounts, budget.categoryId, year, month) <= budget.monthly,
    );
    if (any && held) {
      out.push({
        day: `${monthKey(year, month)}-${pad(daysInMonth(year, month))}`,
        value: 1,
      });
    }
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
  return out;
}

function goalsReached(
  amounts: readonly Amount[],
  goals: readonly SavingsGoal[],
  accounts: readonly MoneyAccount[],
  today: string,
): FactPoint[] {
  const out: FactPoint[] = [];
  for (const goal of goals) {
    const account = accounts.find((row) => row.id === goal.accountId);
    if (!account || !(goal.target > 0)) continue;
    const set = dayKey(goal.createdAt);
    if (set > today) continue;
    const own = amounts
      .filter((amount) => amount.accountId === account.id && amountDay(amount) <= today)
      .sort((a, b) => (amountDay(a) < amountDay(b) ? -1 : amountDay(a) > amountDay(b) ? 1 : 0));
    let balance = account.opening;
    let reached: string | null = null;
    let i = 0;
    // Everything up to the day it was set, then one day of the log at a time.
    for (; i < own.length && amountDay(own[i]) <= set; i++) balance += signed(own[i]);
    if (balance >= goal.target) reached = set;
    while (reached === null && i < own.length) {
      const day = amountDay(own[i]);
      for (; i < own.length && amountDay(own[i]) === day; i++) balance += signed(own[i]);
      if (balance >= goal.target) reached = day;
    }
    if (reached !== null) out.push({ day: reached, value: 1 });
  }
  return out.sort(byDay);
}

const signed = (amount: Amount) => (amount.direction === 'expense' ? -amount.value : amount.value);

/* ------------------------------------------------------------------ */
/* The badges                                                          */
/* ------------------------------------------------------------------ */

/** 1 bronze (c3) · 2 silver (c2) · 3 gold (c1). */
export type BadgeTier = 1 | 2 | 3;

/** How a progress figure is printed. */
type BadgeUnit = 'amounts' | 'loggedDays' | 'months' | 'goals';

interface BadgeDef {
  id: string;
  tier: BadgeTier;
  /** The threshold, in the series' own units. */
  need: number;
  series: keyof LogFacts;
  /** `sum`: the series adds up. `max`: one event has to reach it. */
  measure: 'sum' | 'max';
  unit: BadgeUnit;
  /** English; translated through the catalogue. */
  title: string;
  what: string;
}

/**
 * THE NINE, in the order the gallery shows them: from the first step to the
 * last, so a row reads as a ladder.
 */
export const BADGES: readonly BadgeDef[] = [
  b(
    'amounts1',
    1,
    1,
    'amounts',
    'sum',
    'amounts',
    'First amount',
    'Record your first amount. Transfers are not counted.',
  ),
  b(
    'amounts100',
    2,
    100,
    'amounts',
    'sum',
    'amounts',
    '100 amounts',
    'Record 100 amounts. Transfers are not counted.',
  ),
  b(
    'logging30',
    1,
    30,
    'spendDays',
    'sum',
    'loggedDays',
    '30 days of logging',
    'Record spending on 30 different days.',
  ),
  b(
    'logging100',
    2,
    100,
    'spendDays',
    'sum',
    'loggedDays',
    '100 days of logging',
    'Record spending on 100 different days.',
  ),
  b(
    'logging365',
    3,
    365,
    'spendDays',
    'sum',
    'loggedDays',
    'A year of logging',
    'Record spending on 365 different days.',
  ),
  b(
    'budget1',
    1,
    1,
    'budgetMonths',
    'sum',
    'months',
    'Budget kept',
    'A whole month inside every budget you have set.',
  ),
  b(
    'budget3',
    2,
    3,
    'budgetMonths',
    'sum',
    'months',
    'Budget kept 3 months',
    'Three whole months inside every budget you have set.',
  ),
  b(
    'budget12',
    3,
    12,
    'budgetMonths',
    'sum',
    'months',
    'Budget kept a year',
    'Twelve whole months inside every budget you have set.',
  ),
  b(
    'goal1',
    2,
    1,
    'goalsReached',
    'sum',
    'goals',
    'Goal reached',
    'A savings goal’s account reaches its target.',
  ),
];

function b(
  id: string,
  tier: BadgeTier,
  need: number,
  series: keyof LogFacts,
  measure: 'sum' | 'max',
  unit: BadgeUnit,
  title: string,
  what: string,
): BadgeDef {
  return { id, tier, need, series, measure, unit, title, what };
}

export interface Badge {
  id: string;
  tier: BadgeTier;
  need: number;
  /** The fact series it counts — what its glyph is drawn from. */
  series: keyof LogFacts;
  /** Where the log stands, capped at `need` once earned; never below 0. */
  have: number;
  /** The day the log crossed `need`, or null while locked. */
  earnedOn: string | null;
  /** 0–1, for the bar. 1 only when earned. */
  fraction: number;
  unit: BadgeUnit;
  title: string;
  what: string;
}

/** Every badge, earned or not, in `BADGES` order. Same facts in, same badges out. */
export function achievements(facts: LogFacts): Badge[] {
  return BADGES.map((def) => {
    const series = facts[def.series];
    let have = 0;
    let earnedOn: string | null = null;
    for (const point of series) {
      have = def.measure === 'sum' ? have + point.value : Math.max(have, point.value);
      if (earnedOn === null && have >= def.need) earnedOn = point.day;
    }
    const capped = earnedOn !== null ? def.need : Math.max(0, have);
    return {
      id: def.id,
      tier: def.tier,
      need: def.need,
      series: def.series,
      have: capped,
      earnedOn,
      // 99% until it is truly there, as every other bar in the app.
      fraction: earnedOn !== null ? 1 : Math.min(0.99, capped / def.need),
      unit: def.unit,
      title: def.title,
      what: def.what,
    };
  });
}

/** The gallery's line: how many are earned. */
function earnedCount(badges: readonly Badge[]): number {
  return badges.filter((badge) => badge.earnedOn !== null).length;
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export function tierName(tier: BadgeTier, lang: Language): string {
  return t(tier === 3 ? 'Gold' : tier === 2 ? 'Silver' : 'Bronze', lang);
}

const count = (n: number) => formatValue(Math.floor(n));

/** The noun after a progress figure, agreeing with `need` — `73 / 100 amounts`. */
function unitWord(unit: BadgeUnit, n: number, lang: Language): string {
  const forms: Record<BadgeUnit, [string, string, string]> = {
    amounts: ['amount', 'amounts', 'суммы'],
    loggedDays: ['day logged', 'days logged', 'дня с записями'],
    months: ['month', 'months', 'месяца'],
    goals: ['goal', 'goals', 'цели'],
  };
  const [one, many, few] = forms[unit];
  return plural(n, lang, { one: term('badge', one, lang), few, many: term('badge', many, lang) });
}

/**
 * The progress line: `73 / 100 amounts`. For a one-step badge still locked
 * there is no fraction worth printing, so it says so instead.
 */
export function describeBadgeProgress(badge: Badge, lang: Language): string {
  if (badge.need === 1 && badge.earnedOn === null) return t('Not yet', lang);
  return `${count(badge.have)} / ${count(badge.need)} ${unitWord(badge.unit, badge.need, lang)}`;
}

/** `Earned 14 September 2026`, or null while locked. */
export function describeEarned(badge: Badge, lang: Language): string | null {
  if (badge.earnedOn === null) return null;
  return t('Earned {date}', lang, { date: formatLongDay(badge.earnedOn, lang) });
}

/** The gallery's sentence above the grid. */
export function describeGallery(badges: readonly Badge[], lang: Language): string {
  return t('{n} of {total} earned.', lang, { n: earnedCount(badges), total: badges.length });
}
