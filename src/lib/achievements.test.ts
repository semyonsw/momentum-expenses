import { describe, expect, it } from 'vitest';

import {
  achievements,
  BADGES,
  describeBadgeProgress,
  describeEarned,
  describeGallery,
  logFacts,
  type FactPoint,
  type LogFacts,
  type LogsInput,
} from './achievements';
import { shiftDay } from './days';
import { t, translatedKeys } from './i18n';
import type { Amount, MoneyAccount } from './money';

/**
 * Achievements (E1). Two things matter: every threshold sits exactly where it
 * says (99 is not 100), and the same log always gives the same badges with the
 * same earned dates (they are the LOG's dates, never the clock's).
 */

const TODAY = '2026-10-09';

const at = (day: string, hour = 18) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour).toISOString();
};

let seq = 0;
function amount(day: string, value = 1000, over: Partial<Amount> = {}): Amount {
  seq += 1;
  return {
    id: `a${seq}`,
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value,
    when: { kind: 'day', date: day },
    note: '',
    createdAt: `${day}T10:00:00.000Z`,
    ...over,
  };
}

const EMPTY: LogsInput = { today: TODAY, amounts: [] };

/** `n` consecutive days ending on `last`, oldest first. */
function daysTo(last: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => shiftDay(last, i - n + 1));
}

const badge = (input: LogsInput, id: string) => {
  const found = achievements(logFacts(input)).find((row) => row.id === id);
  if (!found) throw new Error(`no badge ${id}`);
  return found;
};

const emptyFacts = (): LogFacts => logFacts(EMPTY);

describe('the badge list', () => {
  it('has nine badges, with unique ids', () => {
    expect(BADGES.length).toBe(9);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
  });

  it('every title and description is in Russian too', () => {
    const keys = new Set(translatedKeys());
    for (const def of BADGES) {
      expect(keys.has(def.title), def.title).toBe(true);
      expect(keys.has(def.what), def.what).toBe(true);
    }
  });

  it('nothing is earned on an empty phone, and nothing reads below zero', () => {
    const badges = achievements(emptyFacts());
    expect(badges.every((b) => b.earnedOn === null && b.have === 0 && b.fraction === 0)).toBe(true);
    expect(describeGallery(badges, 'en')).toBe(`0 of ${BADGES.length} earned.`);
  });
});

describe('each badge sits exactly on its threshold', () => {
  /** A series that reaches `total` one step short of, or exactly on, the need. */
  function seriesTo(total: number, measure: 'sum' | 'max'): FactPoint[] {
    if (measure === 'max') return [{ day: '2026-03-01', value: total }];
    // Whole units summing to `total`, the last landing on 2026-03-02.
    const points: FactPoint[] = [];
    let left = total;
    const step = Math.max(1, Math.ceil(total / 50));
    while (left > 0) {
      const v = Math.min(step, left);
      left -= v;
      points.push({ day: left === 0 ? '2026-03-02' : '2026-03-01', value: v });
    }
    return points;
  }

  for (const def of BADGES) {
    it(`${def.id}: ${def.need - 1} is locked, ${def.need} is earned`, () => {
      const below = { ...emptyFacts(), [def.series]: seriesTo(def.need - 1, def.measure) };
      const on = { ...emptyFacts(), [def.series]: seriesTo(def.need, def.measure) };
      const locked = achievements(below).find((b) => b.id === def.id)!;
      const earned = achievements(on).find((b) => b.id === def.id)!;
      expect(locked.earnedOn).toBeNull();
      expect(locked.fraction).toBeLessThan(1);
      expect(earned.earnedOn).toBe(def.measure === 'max' ? '2026-03-01' : '2026-03-02');
      expect(earned.fraction).toBe(1);
      expect(earned.have).toBe(def.need);
    });
  }
});

describe('from the logs: money', () => {
  it('transfers are a move, not a record', () => {
    const halves = [
      amount('2026-09-01', 500, { categoryId: 'transfer_out', transferId: 't1' }),
      amount('2026-09-01', 500, {
        categoryId: 'transfer_in',
        direction: 'income',
        transferId: 't1',
      }),
    ];
    expect(badge({ ...EMPTY, amounts: halves }, 'amounts1').earnedOn).toBeNull();
    expect(badge({ ...EMPTY, amounts: halves }, 'logging30').have).toBe(0);
  });

  it('30 days of logging is 30 different days with spending, not 30 amounts', () => {
    const sameDay = Array.from({ length: 40 }, () => amount('2026-09-01'));
    expect(badge({ ...EMPTY, amounts: sameDay }, 'logging30').have).toBe(1);
    const thirty = daysTo('2026-09-30', 30).map((d) => amount(d));
    expect(badge({ ...EMPTY, amounts: thirty.slice(1) }, 'logging30').earnedOn).toBeNull();
    expect(badge({ ...EMPTY, amounts: thirty }, 'logging30').earnedOn).toBe('2026-09-30');
  });

  describe('budget kept', () => {
    const budgets = [{ categoryId: 'food', monthly: 10_000 }];

    it('a complete month inside the budget, on its last day', () => {
      const amounts = [amount('2026-08-10', 10_000)];
      expect(badge({ ...EMPTY, amounts, budgets }, 'budget1').earnedOn).toBe('2026-08-31');
    });

    it('one unit over is not kept', () => {
      const amounts = [amount('2026-08-10', 10_001)];
      expect(badge({ ...EMPTY, amounts, budgets }, 'budget1').earnedOn).toBeNull();
    });

    it('the month still running does not count, and a month with nothing spent proves nothing', () => {
      const amounts = [amount('2026-10-02', 100)];
      expect(badge({ ...EMPTY, amounts, budgets }, 'budget1').earnedOn).toBeNull();
      const gap = [amount('2026-06-02', 100), amount('2026-09-02', 100)];
      // June and September held; July and August had nothing in them.
      expect(logFacts({ ...EMPTY, amounts: gap, budgets }).budgetMonths.map((p) => p.day)).toEqual([
        '2026-06-30',
        '2026-09-30',
      ]);
    });

    it('no budgets, no badge', () => {
      expect(badge({ ...EMPTY, amounts: [amount('2026-08-10')] }, 'budget1').earnedOn).toBeNull();
    });
  });

  it('a savings goal is reached the day its subsection’s balance stood at the target', () => {
    const accounts: MoneyAccount[] = [
      { id: 'save', name: 'Savings', glyph: '🏦', order: 0, opening: 1000, archivedAt: null },
    ];
    const goals = [
      {
        id: 'g',
        name: 'Bike',
        glyph: '🚲',
        target: 5000,
        accountId: 'save',
        createdAt: at('2026-08-01'),
      },
    ];
    const deposit = (day: string, value: number) =>
      amount(day, value, { accountId: 'save', direction: 'income', categoryId: 'salary' });
    const amounts = [deposit('2026-08-10', 3000), deposit('2026-09-10', 999)];
    expect(badge({ ...EMPTY, amounts, goals, accounts }, 'goal1').earnedOn).toBeNull();
    const more = [...amounts, deposit('2026-09-20', 1)];
    expect(badge({ ...EMPTY, amounts: more, goals, accounts }, 'goal1').earnedOn).toBe(
      '2026-09-20',
    );
    // Already there on the day it was set: reached that day.
    const rich = [deposit('2026-07-01', 9000)];
    expect(badge({ ...EMPTY, amounts: rich, goals, accounts }, 'goal1').earnedOn).toBe(
      '2026-08-01',
    );
  });
});

describe('stable across recomputation', () => {
  const input: LogsInput = {
    ...EMPTY,
    amounts: daysTo('2026-09-30', 120).map((d) => amount(d)),
  };

  it('the same log gives the same badges, field for field', () => {
    expect(achievements(logFacts(input))).toEqual(achievements(logFacts(input)));
  });

  it('earned dates are the log’s: a later "today" moves none of them', () => {
    const now = achievements(logFacts(input));
    const later = achievements(logFacts({ ...input, today: '2027-03-01' }));
    for (const b of now.filter((row) => row.earnedOn !== null)) {
      expect(later.find((row) => row.id === b.id)!.earnedOn, b.id).toBe(b.earnedOn);
    }
    expect(now.find((b) => b.id === 'amounts100')!.earnedOn).toBe('2026-09-10');
  });

  it('the order the store keeps amounts in does not matter', () => {
    const reversed = { ...input, amounts: [...input.amounts].reverse() };
    expect(achievements(logFacts(reversed))).toEqual(achievements(logFacts(input)));
  });
});

describe('words', () => {
  it('a locked one-step badge says "Not yet" rather than 0 / 1', () => {
    const b = badge(EMPTY, 'amounts1');
    expect(describeBadgeProgress(b, 'en')).toBe('Not yet');
    expect(describeEarned(b, 'en')).toBeNull();
  });

  it('progress agrees with the need', () => {
    const list = daysTo('2026-09-30', 73).map((d) => amount(d));
    expect(describeBadgeProgress(badge({ ...EMPTY, amounts: list }, 'amounts100'), 'en')).toBe(
      '73 / 100 amounts',
    );
  });

  it('an earned badge names its day', () => {
    const b = badge({ ...EMPTY, amounts: [amount('2026-09-14')] }, 'amounts1');
    expect(describeEarned(b, 'en')).toBe('Earned 14 September 2026');
    expect(describeEarned(b, 'ru')).toBe(t('Earned {date}', 'ru', { date: '14 сентября 2026' }));
  });
});
