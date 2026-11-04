import { describe, expect, it } from 'vitest';

import type { Amount, MoneyCategory } from './money';
import {
  lastMonth,
  monthlyWrappedOffer,
  periodRange,
  previousPeriod,
  wrappedCards,
  wrappedEntry,
  wrappedStats,
  wrappedSummary,
  yearlyWrappedOffer,
  type WrappedInput,
  type WrappedWords,
} from './wrapped';

/**
 * Wrapped (X1). What matters: every figure is a fact on a fixture you can count
 * by hand; a period with nothing spent has NO Wrapped; both languages have every
 * word; and it is offered exactly in the windows IMPLEMENTATION_DECISIONS names.
 */

const SEPT = { kind: 'month', year: 2026, month: 8 } as const;
const TODAY = '2026-10-05';

let amountSeq = 0;
function amount(over: Partial<Amount> & Pick<Amount, 'categoryId' | 'value' | 'when'>): Amount {
  amountSeq += 1;
  return {
    id: `a${amountSeq}`,
    accountId: 'cash',
    direction: 'expense',
    note: '',
    createdAt: '2026-09-01T00:00:00.000Z',
    ...over,
  };
}

const categories: MoneyCategory[] = [
  { id: 'food', name: 'Food', glyph: '🛒', direction: 'expense', order: 0, archivedAt: null },
  { id: 'cafe', name: 'Cafe', glyph: '☕', direction: 'expense', order: 1, archivedAt: null },
  { id: 'home', name: 'Home', glyph: '🏠', direction: 'expense', order: 2, archivedAt: null },
];

/** The fixture: a September with rent, two day amounts, and what must stay out. */
function fixture(): WrappedInput {
  const amounts = [
    amount({ categoryId: 'food', value: 30000, when: { kind: 'day', date: '2026-09-03' } }),
    amount({ categoryId: 'cafe', value: 10000, when: { kind: 'day', date: '2026-09-04' } }),
    amount({ categoryId: 'home', value: 60000, when: { kind: 'month', year: 2026, month: 8 } }),
    // Out: a transfer, an income, another month, another month's rent.
    amount({
      categoryId: 'transfer_out',
      value: 99999,
      when: { kind: 'day', date: '2026-09-05' },
      transferId: 'x',
    }),
    amount({
      categoryId: 'food',
      value: 5000,
      direction: 'income',
      when: { kind: 'day', date: '2026-09-06' },
    }),
    amount({ categoryId: 'food', value: 7777, when: { kind: 'day', date: '2026-10-01' } }),
    amount({ categoryId: 'home', value: 60000, when: { kind: 'month', year: 2026, month: 9 } }),
  ];
  return { period: SEPT, today: TODAY, amounts, categories };
}

const EN: WrappedWords = { currency: 'AMD', scale: 0, lang: 'en' };
const RU: WrappedWords = { ...EN, lang: 'ru' };

describe('periods and offers', () => {
  it('spans the whole month, leap Februaries included, and the whole year', () => {
    expect(periodRange(SEPT)).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(periodRange({ kind: 'month', year: 2028, month: 1 }).to).toBe('2028-02-29');
    expect(periodRange({ kind: 'year', year: 2026 })).toEqual({
      from: '2026-01-01',
      to: '2026-12-31',
    });
  });

  it('steps back across the year seam', () => {
    expect(previousPeriod({ kind: 'month', year: 2027, month: 0 })).toEqual({
      kind: 'month',
      year: 2026,
      month: 11,
    });
    expect(lastMonth('2027-01-20')).toEqual({ kind: 'month', year: 2026, month: 11 });
  });

  it('offers last month on the landing during the first seven days only', () => {
    expect(monthlyWrappedOffer('2026-10-01')).toEqual(SEPT);
    expect(monthlyWrappedOffer('2026-10-07')).toEqual(SEPT);
    expect(monthlyWrappedOffer('2026-10-08')).toBeNull();
    expect(monthlyWrappedOffer('2026-09-30')).toBeNull();
    expect(monthlyWrappedOffer('2027-01-03')).toEqual({ kind: 'month', year: 2026, month: 11 });
  });

  it('offers the year from 1 December to 31 January', () => {
    expect(yearlyWrappedOffer('2026-11-30')).toBeNull();
    expect(yearlyWrappedOffer('2026-12-01')).toEqual({ kind: 'year', year: 2026 });
    expect(yearlyWrappedOffer('2026-12-31')).toEqual({ kind: 'year', year: 2026 });
    expect(yearlyWrappedOffer('2027-01-01')).toEqual({ kind: 'year', year: 2026 });
    expect(yearlyWrappedOffer('2027-01-31')).toEqual({ kind: 'year', year: 2026 });
    expect(yearlyWrappedOffer('2027-02-01')).toBeNull();
  });
});

describe('wrappedStats on the fixture', () => {
  const stats = wrappedStats(fixture())!;

  it('finds the top category, with rent counted in its month and transfers out', () => {
    expect(stats.spending).toEqual({
      total: 100000,
      count: 3,
      wholeMonth: true,
      top: { name: 'Home', glyph: '🏠', value: 60000, share: 0.6 },
    });
  });

  it('covers a year as one period', () => {
    const year = wrappedStats({ ...fixture(), period: { kind: 'year', year: 2026 } })!;
    expect(year.spending.total).toBe(100000 + 7777 + 60000);
    expect(year.spending.count).toBe(5);
  });

  it('is null when nothing was spent in the period', () => {
    expect(
      wrappedStats({ ...fixture(), period: { kind: 'month', year: 2025, month: 0 } }),
    ).toBeNull();
    expect(wrappedStats({ ...fixture(), amounts: [] })).toBeNull();
  });
});

describe('the words', () => {
  const stats = wrappedStats(fixture())!;

  it('writes the cards in English', () => {
    const cards = wrappedCards(stats, EN);
    expect(cards.map((c) => c.key)).toEqual(['title', 'category', 'summary']);
    const byKey = Object.fromEntries(cards.map((c) => [c.key, c]));
    expect(byKey.title).toMatchObject({
      kicker: 'September 2026',
      big: 'Your month',
      line: '3 amounts.',
    });
    expect(byKey.category).toMatchObject({
      big: '60,000',
      unit: 'AMD',
      line: '🏠 Home · 60% of everything that went out.',
      sub: 'Whole-month amounts are counted in their month.',
    });
  });

  it('lays out the summary', () => {
    const summary = wrappedSummary(stats, EN);
    expect(summary.title).toBe('My month in numbers');
    expect(summary.cells.map((c) => [c.label, c.value])).toEqual([['Spent', '100k AMD']]);
  });

  it('labels the entry with the card count, in both languages', () => {
    expect(wrappedEntry(SEPT, 3, 'en')).toEqual({
      title: 'September, wrapped',
      detail: '3 cards · your month in numbers',
    });
    expect(wrappedEntry(SEPT, 8, 'ru')).toEqual({
      title: 'Сентябрь в итогах',
      detail: '8 карточек · ваш месяц в цифрах',
    });
    expect(wrappedEntry({ kind: 'year', year: 2026 }, 3, 'ru').detail).toBe(
      '3 карточки · ваш год в цифрах',
    );
  });

  it('has every word of every card in Russian', () => {
    // The user's own category names and the currency label stay as written.
    const own = ['Home', 'AMD'];
    // …and so do the compact money suffixes, Latin in both languages (T-06).
    const latin = (text: string) =>
      own.reduce((rest, word) => rest.split(word).join(''), text).replace(/\d[kM]\b/g, '');
    const ru = wrappedCards(stats, RU);
    for (const card of ru) {
      for (const field of [card.kicker, card.big, card.unit, card.line, card.sub]) {
        expect(latin(field), `${card.key}: ${field}`).not.toMatch(/[A-Za-z]/);
      }
    }
    const summary = wrappedSummary(stats, RU);
    for (const text of [
      summary.kicker,
      summary.title,
      ...summary.cells.flatMap((c) => [c.label, c.value]),
    ]) {
      expect(latin(text), text).not.toMatch(/[A-Za-z]/);
    }
    // And the English is not the Russian.
    const en = wrappedCards(stats, EN);
    en.forEach((card, i) => {
      if (card.line) expect(card.line).not.toBe(ru[i].line);
    });
  });

  it('speaks Russian plurals', () => {
    const cards = Object.fromEntries(wrappedCards(stats, RU).map((c) => [c.key, c]));
    expect(cards.title.line).toBe('3 суммы.');
  });
});
