import { describe, expect, it } from 'vitest';

import type { GoalProgress, SavingsGoal } from './goals';
import { goalDateLabel, goalFootLine } from './goalsCard';

/**
 * A goal card's corner and foot (3.1): the year only when it is not obvious,
 * and a foot line that is never empty.
 */

function goal(over: Partial<SavingsGoal> = {}): SavingsGoal {
  return {
    id: 'laptop',
    name: 'New laptop',
    glyph: '💻',
    target: 650000,
    by: '2027-03-31',
    accountId: 'cash',
    createdAt: '2026-10-01T00:00:00.000Z',
    ...over,
  };
}

function progress(over: Partial<GoalProgress> = {}): GoalProgress {
  return {
    state: 'active',
    saved: 380000,
    fraction: 380000 / 650000,
    left: 270000,
    months: 6,
    perMonth: 45000,
    ...over,
  };
}

const TODAY = '2026-12-16';

describe('goalDateLabel', () => {
  it('leaves the year off a date inside the next twelve months', () => {
    expect(goalDateLabel(goal(), TODAY)).toBe('By 31 March');
  });

  it('says the year for a date a year or more away', () => {
    expect(goalDateLabel(goal({ by: '2028-01-31' }), TODAY)).toBe('By 31 January 2028');
  });

  it('says No date without one', () => {
    expect(goalDateLabel(goal({ by: undefined }), TODAY)).toBe('No date');
  });
});

describe('goalFootLine', () => {
  it('says what a month needs, in the accent, without the currency', () => {
    expect(goalFootLine(progress(), 'Cash', 'AMD', 0)).toEqual({
      text: '45,000 a month to get there',
      tone: 'accent',
    });
  });

  it('asks for a date when there is none', () => {
    expect(goalFootLine(progress({ months: null, perMonth: null }), 'Cash', 'AMD', 0)).toEqual({
      text: 'Set a date to get a monthly amount',
      tone: 'muted',
    });
  });

  it('says reached in the accent, and a past date or a pause muted', () => {
    expect(goalFootLine(progress({ state: 'reached', left: 0 }), 'Cash', 'AMD', 0).tone).toBe(
      'accent',
    );
    expect(goalFootLine(progress({ state: 'pastDue' }), 'Cash', 'AMD', 0)).toEqual({
      text: 'The date has passed · 270,000 AMD to go',
      tone: 'muted',
    });
    expect(goalFootLine(progress({ state: 'paused' }), 'Cash', 'AMD', 0)).toEqual({
      text: 'Paused · Cash is archived',
      tone: 'muted',
    });
  });
});
