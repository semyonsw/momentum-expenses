import { describe, expect, it } from 'vitest';

import { parseDay, shiftDay, weekdayIndex } from './days';
import {
  describeInsight,
  insights,
  MIN_DAYS_PER_GROUP,
  MIN_RELATIVE,
  type InsightsInput,
} from './insights';
import type { Amount } from './money';

/**
 * Insights (X2). What matters is what is NOT said: nothing below the sample
 * size or the effect size, and no card built on a zero. Then that the words
 * point the right way.
 */

/** Friday 9 Oct 2026: the window is 10 Apr – 8 Oct. */
const TODAY = '2026-10-09';
const YESTERDAY = shiftDay(TODAY, -1);

let seq = 0;
function spend(day: string, value: number, over: Partial<Amount> = {}): Amount {
  seq += 1;
  return {
    id: `a${seq}`,
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value,
    when: { kind: 'day', date: day },
    note: '',
    createdAt: '2026-10-01T00:00:00.000Z',
    ...over,
  };
}

/** Every day from `from` to `to`, inclusive. */
function daysFrom(from: string, to: string = YESTERDAY): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shiftDay(d, 1)) out.push(d);
  return out;
}

const isWeekend = (day: string) => weekdayIndex(parseDay(day) as Date) >= 5;

const base = (over: Partial<InsightsInput> = {}): InsightsInput => ({
  today: TODAY,
  amounts: [],
  ...over,
});

describe('the thresholds', () => {
  it('are the documented ones', () => {
    expect(MIN_DAYS_PER_GROUP).toBe(14);
    expect(MIN_RELATIVE).toBe(0.2);
  });

  it('nothing at all for an empty log', () => {
    expect(insights(base())).toEqual([]);
  });
});

describe('spending on weekends vs weekdays', () => {
  const sixtyDays = daysFrom(shiftDay(YESTERDAY, -59));

  it('compares average spend a day and says by how much, relative to weekdays', () => {
    const amounts = sixtyDays.map((day) => spend(day, isWeekend(day) ? 2000 : 1000));
    const found = insights(base({ amounts })).find((x) => x.id === 'spendOnWeekends');
    expect(found).toMatchObject({
      a: { value: 2000 },
      b: { value: 1000 },
      direction: 'more',
      effect: 100,
    });
    const card = describeInsight(found as never, { currency: 'AMD', scale: 0 }, 'en');
    expect(card.title).toBe('You spend 100% more a day on weekends than on weekdays.');
    expect(card.aText).toBe('2,000 AMD a day');
    expect(card.aBar).toBe(1);
    expect(card.bBar).toBe(0.5);
    expect(card.sample).toMatch(/^based on \d+ weekend days and \d+ weekdays$/);
  });

  it('says "less" the other way round', () => {
    const amounts = sixtyDays.map((day) => spend(day, isWeekend(day) ? 500 : 1000));
    const found = insights(base({ amounts })).find((x) => x.id === 'spendOnWeekends');
    expect(found?.direction).toBe('less');
    expect(found?.effect).toBe(50);
  });

  it('shows nothing for a 10% gap', () => {
    const amounts = sixtyDays.map((day) => spend(day, isWeekend(day) ? 1100 : 1000));
    expect(insights(base({ amounts })).find((x) => x.id === 'spendOnWeekends')).toBeUndefined();
  });

  it('never divides by a weekday group that spent nothing', () => {
    const amounts = sixtyDays.filter(isWeekend).map((day) => spend(day, 1000));
    expect(insights(base({ amounts }))).toEqual([]);
  });

  it('zero spend everywhere is no card', () => {
    // An income starts the money log, and nothing is ever spent.
    const amounts = [spend(sixtyDays[0], 5000, { direction: 'income', categoryId: 'salary' })];
    expect(insights(base({ amounts }))).toEqual([]);
  });

  it('leaves transfers, incomes and whole-month amounts out of the spending', () => {
    const amounts = [
      ...sixtyDays.map((day) => spend(day, 1000)),
      ...sixtyDays
        .filter(isWeekend)
        .flatMap((day) => [
          spend(day, 9000, { categoryId: 'transfer_out', transferId: `t${day}` }),
          spend(day, 9000, { direction: 'income', categoryId: 'salary' }),
        ]),
      spend(sixtyDays[0], 90000, {
        when: { kind: 'month', month: sixtyDays[0].slice(0, 7) } as never,
      }),
    ];
    expect(insights(base({ amounts })).find((x) => x.id === 'spendOnWeekends')).toBeUndefined();
  });

  it('needs 14 days in each group: five weeks of money is not enough weekends', () => {
    const recent = daysFrom(shiftDay(YESTERDAY, -34));
    const amounts = recent.map((day) => spend(day, isWeekend(day) ? 3000 : 1000));
    expect(insights(base({ amounts })).find((x) => x.id === 'spendOnWeekends')).toBeUndefined();
  });
});

describe('the words', () => {
  it('names the sample in Russian too, with plurals', () => {
    const amounts = daysFrom(shiftDay(YESTERDAY, -59)).map((day) =>
      spend(day, isWeekend(day) ? 2000 : 1000),
    );
    const [found] = insights(base({ amounts }));
    const ru = describeInsight(found, { currency: 'AMD', scale: 0 }, 'ru');
    expect(ru.sample).toMatch(/^выборка: \d+ выходных? дн/);
  });

  it('counts only from the first amount: a log a month old has no weekend card', () => {
    const amounts = daysFrom(shiftDay(YESTERDAY, -20)).map((day) =>
      spend(day, isWeekend(day) ? 5000 : 1000),
    );
    expect(insights(base({ amounts }))).toEqual([]);
  });
});
