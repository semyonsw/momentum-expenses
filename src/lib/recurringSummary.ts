/**
 * The Recurring screen's headline (3.1): one period as the big number and the
 * others as a line under it —
 *
 *   246,900 AMD a month
 *   Plus 64,000 AMD a year
 *
 * Same rule as `describeTotals` in `recurring.ts`, which this splits for the
 * layout: outgoing payments only, each period stated as itself and never
 * converted (a weekly payment × 4.33 is a guess about five-Monday months). The
 * LEAD is the month when there is one — it is the period a budget and a salary
 * are both in — else the week, else the year.
 */

import { t, type Language } from './i18n';
import { formatMoney, formatValue } from './money';
import type { RecurringPayment, ScheduleKind } from './recurring';

export type RecurringSums = Record<ScheduleKind, number>;

export function recurringSums(items: readonly RecurringPayment[]): RecurringSums {
  const sums: RecurringSums = { monthly: 0, weekly: 0, yearly: 0 };
  for (const item of items) {
    if (item.direction !== 'expense') continue;
    sums[item.schedule.kind] += item.value;
  }
  return sums;
}

const ORDER: readonly ScheduleKind[] = ['monthly', 'weekly', 'yearly'];

function per(kind: ScheduleKind, currency: string, lang: Language): string {
  if (kind === 'weekly') return t('{currency} a week', lang, { currency });
  if (kind === 'yearly') return t('{currency} a year', lang, { currency });
  return t('{currency} a month', lang, { currency });
}

export interface RecurringHeadline {
  /** `246,900` and `AMD a month`; null when nothing goes out. */
  lead: { figure: string; unit: string } | null;
  /** `Plus 64,000 AMD a year`, one per other period that has any. */
  rest: string[];
}

export function recurringHeadline(
  sums: RecurringSums,
  currency: string,
  scale: number,
  lang: Language = 'en',
): RecurringHeadline {
  const kinds = ORDER.filter((kind) => sums[kind] > 0);
  if (kinds.length === 0) return { lead: null, rest: [] };
  const [first, ...others] = kinds;
  return {
    lead: { figure: formatValue(sums[first], scale), unit: per(first, currency, lang) },
    rest: others.map((kind) =>
      t('Plus {amount} {per}', lang, {
        amount: formatMoney(sums[kind], currency, scale),
        per:
          kind === 'weekly'
            ? t('a week', lang)
            : kind === 'yearly'
              ? t('a year', lang)
              : t('a month', lang),
      }),
    ),
  };
}
