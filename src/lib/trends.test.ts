import { describe, expect, it } from 'vitest';

import { TREND_RANGES, bucketOf, rangeLength } from './trends';

/** The five windows the money history is read through. */
describe('the ranges', () => {
  it('cover a week, a month, a quarter and a year, and all time is bounded by the data', () => {
    expect(TREND_RANGES.map(rangeLength)).toEqual([7, 30, 90, 365, null]);
  });

  it('plot day by day up to a quarter, month by month past it', () => {
    expect(TREND_RANGES.map(bucketOf)).toEqual(['day', 'day', 'day', 'month', 'month']);
  });
});
