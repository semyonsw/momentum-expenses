/**
 * Wrapped (X1): a month or a year of spending, told as a short run of story
 * cards — one fact a card, then a summary laid out to be kept.
 *
 *   SEPTEMBER 2026        TOP CATEGORY            SUMMARY
 *   Your month            42,300 AMD              ╭ 9:16 ──────╮
 *   96 amounts.           Groceries · 31% of      │ SPENT 136k │
 *                         everything that went    ╰────────────╯
 *                         out.
 *
 * ── WHAT EACH CARD IS ALLOWED TO SAY ──────────────────────────────────────
 *
 * The house rule every summary in the app keeps: every figure
 * is something the log can stand behind, and a card with nothing behind it is
 * NOT DRAWN — a period with nothing spent in it has no Wrapped at all.
 *
 *  • TOP CATEGORY is expenses only, transfers out (`isSpending`), and here a
 *    whole-month amount (rent) DOES count — it belongs to its month, so a month's
 *    Wrapped that left it out would understate the month. The card says so.
 *
 * Rejected: any "you beat 87% of users": there are no other users, and nothing
 * leaves the phone.
 *
 * ── WHEN IT IS OFFERED ────────────────────────────────────────────────────
 *
 * IMPLEMENTATION_DECISIONS, T-10: last month's is reachable from the history at
 * any time, and from a Landing card during the first seven days of a month; the
 * year's is offered 1 December – 31 January (the current year in December, the
 * year just gone in January). `monthlyWrappedOffer` and `yearlyWrappedOffer` are
 * those two windows and nothing else — no dismissal to store, the card simply
 * stops being offered when its window closes.
 *
 * Pure: the store is read by `hooks/useWrapped.ts` and handed in.
 */

import { formatMonth, pad, parseDay } from './days';
import { plural, t, type Language } from './i18n';
import { formatValue, type Amount, type MoneyCategory } from './money';
import { compactMoney, isSpending } from './moneyCalendar';

/* ------------------------------------------------------------------ */
/* Periods and when they are offered                                   */
/* ------------------------------------------------------------------ */

/** `month` is 0-based, as `Date` uses it (and `AmountWhen`). */
export type WrappedPeriod =
  { kind: 'month'; year: number; month: number } | { kind: 'year'; year: number };

export interface DayRange {
  from: string;
  to: string;
}

/** First and last day of the period, as local `YYYY-MM-DD` keys. */
export function periodRange(period: WrappedPeriod): DayRange {
  if (period.kind === 'year') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  const days = new Date(period.year, period.month + 1, 0).getDate();
  const prefix = `${period.year}-${pad(period.month + 1)}`;
  return { from: `${prefix}-01`, to: `${prefix}-${pad(days)}` };
}

/** The month or year before. */
export function previousPeriod(period: WrappedPeriod): WrappedPeriod {
  if (period.kind === 'year') return { kind: 'year', year: period.year - 1 };
  return period.month === 0
    ? { kind: 'month', year: period.year - 1, month: 11 }
    : { kind: 'month', year: period.year, month: period.month - 1 };
}

/** The month before the one `today` is in — what the histories open. */
export function lastMonth(today: string): WrappedPeriod {
  const date = parseDay(today) ?? new Date();
  return previousPeriod({ kind: 'month', year: date.getFullYear(), month: date.getMonth() });
}

/** Last month's Wrapped, during the first seven days of a month; otherwise null. */
export function monthlyWrappedOffer(today: string): WrappedPeriod | null {
  const date = parseDay(today);
  if (!date || date.getDate() > 7) return null;
  return lastMonth(today);
}

/** The year's Wrapped: this year all December, the year just gone all January. */
export function yearlyWrappedOffer(today: string): WrappedPeriod | null {
  const date = parseDay(today);
  if (!date) return null;
  if (date.getMonth() === 11) return { kind: 'year', year: date.getFullYear() };
  if (date.getMonth() === 0) return { kind: 'year', year: date.getFullYear() - 1 };
  return null;
}
/* ------------------------------------------------------------------ */
/* The stats                                                           */
/* ------------------------------------------------------------------ */

export interface WrappedInput {
  period: WrappedPeriod;
  today: string;
  amounts: readonly Amount[];
  categories: readonly MoneyCategory[];
}

export interface WrappedStats {
  period: WrappedPeriod;
  spending: {
    /** In the money log's integers. */
    total: number;
    count: number;
    top: { name: string; glyph: string; value: number; share: number } | null;
    /** A whole-month amount is in the total. */
    wholeMonth: boolean;
  };
}

const within = (day: string, range: DayRange) => day >= range.from && day <= range.to;

function amountInPeriod(amount: Amount, period: WrappedPeriod, range: DayRange): boolean {
  if (amount.when.kind === 'day') return within(amount.when.date, range);
  if (amount.when.year !== period.year) return false;
  return period.kind === 'year' || amount.when.month === period.month;
}

function spendingIn(input: WrappedInput, range: DayRange): WrappedStats['spending'] | null {
  const byCategory = new Map<string, number>();
  let total = 0;
  let count = 0;
  let wholeMonth = false;
  for (const amount of input.amounts) {
    if (!isSpending(amount) || !amountInPeriod(amount, input.period, range)) continue;
    total += amount.value;
    count += 1;
    if (amount.when.kind === 'month') wholeMonth = true;
    byCategory.set(amount.categoryId, (byCategory.get(amount.categoryId) ?? 0) + amount.value);
  }
  if (total <= 0) return null;

  let topId: string | null = null;
  let topValue = 0;
  for (const [id, value] of byCategory) {
    if (value > topValue) {
      topId = id;
      topValue = value;
    }
  }
  const category = input.categories.find((c) => c.id === topId);
  return {
    total,
    count,
    wholeMonth,
    top: category
      ? { name: category.name, glyph: category.glyph, value: topValue, share: topValue / total }
      : null,
  };
}

/** The period in the log, or null when nothing was spent in it. */
export function wrappedStats(input: WrappedInput): WrappedStats | null {
  const spending = spendingIn(input, periodRange(input.period));
  return spending ? { period: input.period, spending } : null;
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

export type WrappedCardKey = 'title' | 'category' | 'summary';

/** One story card. Empty strings are lines the card does not have. */
export interface WrappedCard {
  key: WrappedCardKey;
  kicker: string;
  big: string;
  unit: string;
  line: string;
  sub: string;
}

export interface WrappedWords {
  currency: string;
  /** The money log's decimal scale (`lib/moneyUnits.ts`). */
  scale: number;
  lang: Language;
}

/** "September 2026" / "2026". */
function periodLabel(period: WrappedPeriod, lang: Language): string {
  return period.kind === 'year'
    ? String(period.year)
    : formatMonth(period.year, period.month, lang);
}

/** The story cards, title first and summary last, with only the cards that have something. */
export function wrappedCards(stats: WrappedStats, words: WrappedWords): WrappedCard[] {
  const { lang } = words;
  const yearly = stats.period.kind === 'year';
  const cards: WrappedCard[] = [];
  const n = stats.spending.count;

  cards.push({
    key: 'title',
    kicker: periodLabel(stats.period, lang),
    big: t(yearly ? 'Your year' : 'Your month', lang),
    unit: '',
    line: `${formatValue(n)} ${plural(n, lang, { one: t('amount', lang), few: 'суммы', many: t('amounts', lang) })}.`,
    sub: t('Tap the right side to step through.', lang),
  });

  if (stats.spending.top) {
    const { top, wholeMonth } = stats.spending;
    const percent = Math.round(top.share * 100);
    cards.push({
      key: 'category',
      kicker: t('Top category', lang),
      big: formatValue(top.value, words.scale),
      unit: words.currency,
      line:
        percent >= 100
          ? t('{category} · all of it.', lang, { category: `${top.glyph} ${top.name}`.trim() })
          : t('{category} · {percent}% of everything that went out.', lang, {
              category: `${top.glyph} ${top.name}`.trim(),
              percent,
            }),
      sub: wholeMonth
        ? t('Whole-month amounts are counted in their month.', lang)
        : t('Expenses only. Transfers between accounts are not spending.', lang),
    });
  }

  cards.push({ key: 'summary', kicker: t('Summary', lang), big: '', unit: '', line: '', sub: '' });
  return cards;
}

/** The summary card: a title and its figures. */
export interface WrappedSummary {
  kicker: string;
  title: string;
  cells: { key: string; label: string; value: string }[];
}

export function wrappedSummary(stats: WrappedStats, words: WrappedWords): WrappedSummary {
  const { lang } = words;
  return {
    kicker: periodLabel(stats.period, lang),
    title: t(stats.period.kind === 'year' ? 'My year in numbers' : 'My month in numbers', lang),
    cells: [
      {
        key: 'spent',
        label: t('Spent', lang),
        value: `${compactMoney(stats.spending.total, words.scale)} ${words.currency}`,
      },
    ],
  };
}

/** The entry row: "September, wrapped" and "8 cards · your month in numbers". */
export function wrappedEntry(
  period: WrappedPeriod,
  cardCount: number,
  lang: Language,
): { title: string; detail: string } {
  const name =
    period.kind === 'year'
      ? String(period.year)
      : formatMonth(period.year, period.month, lang).split(' ')[0];
  const cards = `${cardCount} ${plural(cardCount, lang, {
    one: t('card', lang),
    few: 'карточки',
    many: t('cards', lang),
  })}`;
  return {
    title: t('{period}, wrapped', lang, { period: name }),
    detail: t(
      period.kind === 'year' ? '{cards} · your year in numbers' : '{cards} · your month in numbers',
      lang,
      {
        cards,
      },
    ),
  };
}
