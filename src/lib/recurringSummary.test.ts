import { describe, expect, it } from 'vitest';

import type { RecurringPayment } from './recurring';
import { recurringHeadline, recurringSums } from './recurringSummary';

/**
 * The Recurring headline (3.1): outgoing only, each period as itself, the month
 * leading when there is one.
 */

function payment(over: Partial<RecurringPayment> = {}): RecurringPayment {
  return {
    id: 'rent',
    name: 'Rent',
    categoryId: 'home',
    accountId: 'cash',
    direction: 'expense',
    value: 150000,
    schedule: { kind: 'monthly', day: 5 },
    startsOn: '2026-09-01',
    note: '',
    handled: {},
    createdAt: '2026-09-01T00:00:00.000Z',
    ...over,
  };
}

describe('recurringSums', () => {
  it('adds each period separately and skips income', () => {
    const sums = recurringSums([
      payment(),
      payment({ value: 96900 }),
      payment({ value: 64000, schedule: { kind: 'yearly', month: 2, day: 3 } }),
      payment({ value: 500000, direction: 'income' }),
    ]);
    expect(sums).toEqual({ monthly: 246900, weekly: 0, yearly: 64000 });
  });
});

describe('recurringHeadline', () => {
  it('leads with the month and adds the rest as Plus lines', () => {
    expect(recurringHeadline({ monthly: 246900, weekly: 0, yearly: 64000 }, 'AMD', 0)).toEqual({
      lead: { figure: '246,900', unit: 'AMD a month' },
      rest: ['Plus 64,000 AMD a year'],
    });
  });

  it('leads with the week when there is no monthly payment', () => {
    expect(recurringHeadline({ monthly: 0, weekly: 3000, yearly: 64000 }, 'AMD', 0)).toEqual({
      lead: { figure: '3,000', unit: 'AMD a week' },
      rest: ['Plus 64,000 AMD a year'],
    });
  });

  it('has no lead when nothing goes out', () => {
    expect(recurringHeadline({ monthly: 0, weekly: 0, yearly: 0 }, 'AMD', 0)).toEqual({
      lead: null,
      rest: [],
    });
  });
});
