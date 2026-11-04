/**
 * A Wrapped period, read off the store — the one place the screen and the
 * history rows get their numbers from, so the "3 cards" on an entry is the
 * number of cards the screen then shows.
 *
 * `null` in, `null` out, so a caller with no period to offer can still call it
 * unconditionally. The arithmetic is all `lib/wrapped.ts`.
 */

import { useMemo } from 'react';

import {
  wrappedCards,
  wrappedStats,
  wrappedSummary,
  type WrappedCard,
  type WrappedPeriod,
  type WrappedSummary,
} from '../lib/wrapped';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import { useMoneyScale } from './useMoneyScale';
import { useToday } from './useToday';
import { useLanguage } from './useT';

export interface WrappedView {
  cards: WrappedCard[];
  summary: WrappedSummary;
}

export function useWrapped(period: WrappedPeriod | null): WrappedView | null {
  const today = useToday();
  const lang = useLanguage();
  const amounts = useMoney((s) => s.amounts);
  const categories = useMoney((s) => s.categories);
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();

  // Keyed on the period's parts, so a fresh `{…}` literal each render is not a change.
  const kind = period?.kind ?? null;
  const year = period?.year ?? 0;
  const month = period?.kind === 'month' ? period.month : 0;

  const stats = useMemo(() => {
    if (kind === null) return null;
    const p: WrappedPeriod = kind === 'year' ? { kind, year } : { kind, year, month };
    return wrappedStats({ period: p, today, amounts, categories });
  }, [amounts, categories, kind, month, today, year]);

  return useMemo(() => {
    if (!stats) return null;
    const words = { currency, scale, lang };
    return { cards: wrappedCards(stats, words), summary: wrappedSummary(stats, words) };
  }, [currency, lang, scale, stats]);
}
