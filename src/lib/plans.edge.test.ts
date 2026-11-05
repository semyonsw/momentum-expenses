import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  alertKey,
  budgetAlertsDue,
  budgetStatus,
  daysInMonth,
  describeBudgetMonth,
  inMonth,
  monthElapsed,
  pruneFired,
  sanitizeBudgets,
  spentInMonth,
  type Budget,
} from './budgets';
import { daysBetween, shiftDay, weekEnd, weekStart } from './days';
import { averageDailySpend, monthEndForecast, monthEndOf } from './forecast';
import { goalPercent, goalProgress, monthsLeft, perMonthNeeded, sanitizeGoals } from './goals';
import type { Amount, MoneyAccount, MoneyCategory } from './money';
import {
  amountWhenFor,
  dueOccurrences,
  nextOccurrence,
  occurrencesBetween,
  periodOf,
  sanitizeRecurring,
  type RecurringPayment,
} from './recurring';

/**
 * The plans — budgets, recurring payments, goals, the forecast — at the seams of
 * the calendar: 31st-of-the-month rent, a yearly payment on 29 February, a month
 * that ends on a Saturday in one year and a Sunday in the next, and the two
 * nights a year a local day is 23 or 25 hours long. Every date in the app is a
 * LOCAL `YYYY-MM-DD`, so the DST block runs in a zone that actually shifts.
 */

function amount(over: Partial<Amount> = {}): Amount {
  return {
    id: 'a',
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value: 100,
    when: { kind: 'day', date: '2026-10-05' },
    note: '',
    createdAt: '2026-10-05T10:00:00.000Z',
    ...over,
  };
}

function payment(over: Partial<RecurringPayment> = {}): RecurringPayment {
  return {
    id: 'rent',
    name: 'Rent',
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value: 1000,
    schedule: { kind: 'monthly', day: 31 },
    startsOn: '2026-01-01',
    note: '',
    handled: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
}

const food: MoneyCategory = {
  id: 'food',
  name: 'Food',
  glyph: '🧊',
  direction: 'expense',
  order: 0,
  archivedAt: null,
};

const cash: MoneyAccount = {
  id: 'cash',
  name: 'Cash',
  glyph: '💵',
  order: 0,
  opening: 0,
  archivedAt: null,
};

describe('budgets across month and year boundaries', () => {
  it('a whole-month amount counts for its month only, December included', () => {
    const december = amount({ when: { kind: 'month', year: 2026, month: 11 }, value: 500 });
    expect(inMonth(december, 2026, 11)).toBe(true);
    expect(inMonth(december, 2027, 0)).toBe(false);
    expect(spentInMonth([december], 'food', 2026, 11)).toBe(500);
  });

  it('31 December and 1 January land in different months', () => {
    const eve = amount({ id: 'e', when: { kind: 'day', date: '2026-12-31' }, value: 1 });
    const day = amount({ id: 'd', when: { kind: 'day', date: '2027-01-01' }, value: 2 });
    expect(spentInMonth([eve, day], 'food', 2026, 11)).toBe(1);
    expect(spentInMonth([eve, day], 'food', 2027, 0)).toBe(2);
  });

  it('February is 28 or 29 days, and the tick reaches 1 on its last day', () => {
    expect(daysInMonth(2026, 1)).toBe(28);
    expect(daysInMonth(2028, 1)).toBe(29);
    expect(monthElapsed(2028, 1, '2028-02-29')).toBe(1);
    expect(monthElapsed(2026, 1, '2026-02-28')).toBe(1);
    expect(monthElapsed(2026, 11, '2027-01-01')).toBe(1);
    expect(monthElapsed(2027, 0, '2026-12-31')).toBe(0);
    expect(describeBudgetMonth(2028, 1, '2028-02-29')).toBe('February · day 29 of 29.');
  });

  it('a malformed today reads as a month not yet begun', () => {
    expect(monthElapsed(2026, 9, 'not-a-day')).toBe(0);
  });

  it('a zero budget never divides by zero', () => {
    const status = budgetStatus({ categoryId: 'food', monthly: 0 }, [], 2026, 9, '2026-10-05');
    expect(status.fraction).toBe(0);
    expect(Number.isFinite(status.fraction)).toBe(true);
  });

  it('the validator drops junk figures and keeps the first of a duplicate', () => {
    const known = new Set(['food']);
    expect(
      sanitizeBudgets(
        [
          { categoryId: 'food', monthly: 'NaN' },
          { categoryId: 'food', monthly: -5 },
          { categoryId: 'food', monthly: 0.4 },
          { categoryId: 'food', monthly: Infinity },
          { categoryId: 'food', monthly: '1200.6', alerts: 'yes' },
          { categoryId: 'food', monthly: 7 },
          null,
          'food',
        ],
        known,
      ),
    ).toEqual([{ categoryId: 'food', monthly: 1201 }]);
    expect(sanitizeBudgets({ food: 1 }, known)).toEqual([]);
  });

  it('alerts fire once a month, and a new month starts again', () => {
    const budgets: Budget[] = [{ categoryId: 'food', monthly: 1000, alerts: true }];
    const spentDec = amount({ when: { kind: 'day', date: '2026-12-31' }, value: 900 });
    const dec = budgetAlertsDue({
      budgets,
      categories: [food],
      amounts: [spentDec],
      year: 2026,
      month: 11,
      fired: [],
    });
    expect(dec.fire.map((a) => a.threshold)).toEqual([80]);
    const spentJan = amount({ id: 'j', when: { kind: 'day', date: '2027-01-02' }, value: 900 });
    const jan = budgetAlertsDue({
      budgets,
      categories: [food],
      amounts: [spentDec, spentJan],
      year: 2027,
      month: 0,
      fired: dec.record,
    });
    expect(jan.record).toEqual([alertKey('food', 2027, 0, 80)]);
    expect(pruneFired([...dec.record, ...jan.record], 2027, 0)).toEqual(jan.record);
  });

  it('exactly 80% fires; one unit under does not', () => {
    const budgets: Budget[] = [{ categoryId: 'food', monthly: 1000, alerts: true }];
    const at = (value: number) =>
      budgetAlertsDue({
        budgets,
        categories: [food],
        amounts: [amount({ value })],
        year: 2026,
        month: 9,
        fired: [],
      }).fire.length;
    expect(at(799)).toBe(0);
    expect(at(800)).toBe(1);
  });
});

describe('recurring at month end and on 29 February', () => {
  it('a yearly 29 February falls on the 28th outside leap years, once a year', () => {
    const leap = { kind: 'yearly', month: 1, day: 29 } as const;
    expect(occurrencesBetween(leap, '2027-01-01', '2029-12-31')).toEqual([
      '2027-02-28',
      '2028-02-29',
      '2029-02-28',
    ]);
    expect(periodOf(leap, '2028-02-29')).toBe('Y:2028');
  });

  it('a monthly 29th, 30th and 31st each fall once in February', () => {
    for (const day of [29, 30, 31]) {
      expect(occurrencesBetween({ kind: 'monthly', day }, '2026-02-01', '2026-02-28')).toEqual([
        '2026-02-28',
      ]);
    }
  });

  it('a run across New Year walks December into January', () => {
    expect(occurrencesBetween({ kind: 'monthly', day: 31 }, '2026-11-15', '2027-02-15')).toEqual([
      '2026-11-30',
      '2026-12-31',
      '2027-01-31',
    ]);
  });

  it('a weekly run steps a week at a time over New Year', () => {
    // Fridays: 1 Jan 2027 is one.
    expect(occurrencesBetween({ kind: 'weekly', weekday: 4 }, '2026-12-20', '2027-01-10')).toEqual([
      '2026-12-25',
      '2027-01-01',
      '2027-01-08',
    ]);
  });

  it('a backwards or malformed range is empty, not an endless loop', () => {
    expect(occurrencesBetween({ kind: 'monthly', day: 1 }, '2026-12-01', '2026-01-01')).toEqual([]);
    expect(occurrencesBetween({ kind: 'monthly', day: 1 }, 'x', '2026-01-01')).toEqual([]);
  });

  it('a payment that starts mid-month waits for its first date', () => {
    const item = payment({ schedule: { kind: 'monthly', day: 5 }, startsOn: '2026-10-06' });
    expect(dueOccurrences(item, '2026-10-31')).toEqual([]);
    expect(nextOccurrence(item, '2026-10-31')).toBe('2026-11-05');
  });

  it('a whole-month confirm in December writes for December, not month 12', () => {
    const item = payment({ wholeMonth: true });
    expect(amountWhenFor(item, '2026-12-31')).toEqual({ kind: 'month', year: 2026, month: 11 });
  });

  it('the validator refuses an impossible schedule or start day', () => {
    const directions = new Map([['food', 'expense' as const]]);
    const accounts = new Set(['cash']);
    const kept = sanitizeRecurring(
      [
        payment({ id: '1', schedule: { kind: 'monthly', day: 32 } }),
        payment({ id: '2', schedule: { kind: 'yearly', month: 12, day: 1 } }),
        payment({ id: '3', startsOn: '2026-02-30' }),
        payment({ id: '4', value: 0 }),
        payment({ id: '5', value: -1500.4 }),
        payment({ id: '5', value: 1 }),
      ],
      directions,
      accounts,
      'cash',
    );
    expect(kept.map((item) => [item.id, item.value])).toEqual([['5', 1500]]);
  });
});

describe('goals', () => {
  it('months left from the 31st clamp through short months', () => {
    expect(monthsLeft('2026-01-31', '2026-02-28')).toBe(1);
    expect(monthsLeft('2026-01-31', '2026-03-01')).toBe(2);
    expect(monthsLeft('2026-12-15', '2027-12-15')).toBe(12);
    expect(monthsLeft('2028-02-29', '2029-02-28')).toBe(12);
  });

  it('per month rounds up in whole units and never asks for less than nothing', () => {
    expect(perMonthNeeded(1, 3, 0)).toBe(1);
    expect(perMonthNeeded(1, 3, 2)).toBe(100);
    expect(perMonthNeeded(0, 3, 0)).toBe(0);
    expect(perMonthNeeded(-50, 3, 0)).toBe(0);
    expect(perMonthNeeded(1000, 0, 0)).toBe(1000);
  });

  it('a balance below zero reads 0% and the whole target still to go', () => {
    const goal = {
      id: 'g',
      name: 'Car',
      glyph: '🚗',
      target: 1000,
      accountId: 'cash',
      createdAt: '',
    };
    const progress = goalProgress(goal, [{ ...cash, opening: -300 }], [], '2026-10-05', 0);
    expect(progress.fraction).toBe(0);
    expect(progress.left).toBe(1300);
    expect(goalPercent(progress)).toBe(0);
  });

  it('one unit short is 99%, never 100%', () => {
    const goal = {
      id: 'g',
      name: 'Car',
      glyph: '🚗',
      target: 100_000,
      accountId: 'cash',
      createdAt: '',
    };
    const progress = goalProgress(goal, [{ ...cash, opening: 99_999 }], [], '2026-10-05', 0);
    expect(goalPercent(progress)).toBe(99);
  });

  it('the validator drops a goal with a bad date but not its money', () => {
    const [goal] = sanitizeGoals(
      [{ id: 'g', name: ' Car ', target: '5000', accountId: 'cash', by: '2026-02-30' }],
      new Set(['cash']),
    );
    expect(goal).toMatchObject({ name: 'Car', target: 5000, glyph: '🎯' });
    expect(goal.by).toBeUndefined();
  });
});

describe('the forecast at month and year ends', () => {
  it('the month end of December is 31 December, of a leap February the 29th', () => {
    expect(monthEndOf('2026-12-01')).toBe('2026-12-31');
    expect(monthEndOf('2028-02-10')).toBe('2028-02-29');
    expect(monthEndOf('garbage')).toBe('garbage');
  });

  it('a monthly-31st payment still due on 31 December is planned', () => {
    const history = Array.from({ length: 28 }, (_, i) =>
      amount({
        id: `h${i}`,
        value: 10,
        when: { kind: 'day', date: shiftDay('2026-12-20', -i - 1) },
      }),
    );
    const forecast = monthEndForecast({
      accounts: [{ ...cash, opening: 10_000 }],
      amounts: history,
      recurring: [payment({ startsOn: '2026-12-01' })],
      accountId: null,
      today: '2026-12-20',
    });
    expect(forecast).not.toBeNull();
    expect(forecast?.on).toBe('2026-12-31');
    expect(forecast?.planned).toBe(-1000);
    expect(forecast?.daysLeft).toBe(11);
    expect(forecast?.spendAhead).toBe(110);
    expect(forecast?.value).toBe(10_000 - 280 - 1000 - 110);
  });

  it('an average of nothing spent is zero, not NaN', () => {
    const income = amount({ direction: 'income', when: { kind: 'day', date: '2026-09-01' } });
    expect(averageDailySpend({ amounts: [income], accountId: null, today: '2026-10-05' })).toEqual({
      perDay: 0,
      days: 28,
    });
  });
});

describe('local days across a DST shift', () => {
  const saved = process.env.TZ;
  beforeAll(() => {
    // Europe/Berlin: 29 Mar 2026 is 23 hours long, 25 Oct 2026 is 25.
    process.env.TZ = 'Europe/Berlin';
  });
  afterAll(() => {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  });

  it('a 23-hour and a 25-hour day are each one day', () => {
    expect(daysBetween('2026-03-28', '2026-03-29')).toBe(1);
    expect(daysBetween('2026-03-29', '2026-03-30')).toBe(1);
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
    expect(shiftDay('2026-03-29', 1)).toBe('2026-03-30');
    expect(shiftDay('2026-10-25', 1)).toBe('2026-10-26');
    expect(shiftDay('2026-10-26', -1)).toBe('2026-10-25');
  });

  it('the weeks either side of a shift are seven days, Monday to Sunday', () => {
    expect(weekStart('2026-03-29')).toBe('2026-03-23');
    expect(weekEnd('2026-03-23')).toBe('2026-03-29');
    expect(weekStart('2026-10-25')).toBe('2026-10-19');
    expect(weekEnd('2026-10-26')).toBe('2026-11-01');
  });

  it('a weekly payment keeps its weekday through both shifts', () => {
    expect(occurrencesBetween({ kind: 'weekly', weekday: 6 }, '2026-03-20', '2026-04-06')).toEqual([
      '2026-03-22',
      '2026-03-29',
      '2026-04-05',
    ]);
    expect(occurrencesBetween({ kind: 'weekly', weekday: 0 }, '2026-10-20', '2026-11-03')).toEqual([
      '2026-10-26',
      '2026-11-02',
    ]);
  });

  it('the month tick counts calendar days, not 24-hour blocks', () => {
    expect(monthElapsed(2026, 2, '2026-03-31')).toBe(1);
    expect(monthElapsed(2026, 9, '2026-10-31')).toBe(1);
    expect(describeBudgetMonth(2026, 9, '2026-10-26')).toBe('October · day 26 of 31.');
  });
});
