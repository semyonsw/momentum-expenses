import { describe, expect, it } from 'vitest';

import {
  areaPath,
  axisLabel,
  axisLabelIndices,
  bucketWord,
  dayHeading,
  HISTORY_RANGE_SHORT,
  linePath,
  pathLength,
  peakIndex,
  plotSeries,
  shortDay,
  shortMonth,
} from './moneyHistoryChart';
import { TREND_RANGES } from './trends';

const BOX = { width: 300, top: 10, bottom: 110 };

describe('plotSeries', () => {
  it('fromZero: zero on the floor, the max on the ceiling', () => {
    const points = plotSeries([0, 50, 100], BOX, 'fromZero');
    expect(points.map((p) => p.y)).toEqual([110, 60, 10]);
    expect(points.map((p) => p.x)).toEqual([0, 150, 300]);
  });

  it('fit: the min on the floor, not zero', () => {
    const points = plotSeries([9000, 12000], BOX, 'fit');
    expect(points.map((p) => p.y)).toEqual([110, 10]);
  });

  it('a level series draws mid-box (fit) or on the floor (all zero)', () => {
    expect(plotSeries([5, 5, 5], BOX, 'fit').every((p) => p.y === 60)).toBe(true);
    expect(plotSeries([0, 0], BOX, 'fromZero').every((p) => p.y === 110)).toBe(true);
  });

  it('keeps the inset clear at both ends, whatever the width', () => {
    const points = plotSeries([1, 2, 3], { ...BOX, width: 360, inset: 4 }, 'fit');
    expect(points[0].x).toBe(4);
    expect(points[2].x).toBe(356);
  });

  it('treats a non-finite value as zero rather than poisoning the scale', () => {
    const points = plotSeries([Number.NaN, 10], BOX, 'fromZero');
    expect(points.every((p) => Number.isFinite(p.y))).toBe(true);
  });
});

describe('paths', () => {
  it('draws nothing under two points', () => {
    expect(linePath([{ x: 0, y: 0 }])).toBe('');
    expect(areaPath([{ x: 0, y: 0 }], 100)).toBe('');
  });

  it('closes the area down to the baseline', () => {
    const points = [
      { x: 0, y: 50 },
      { x: 100, y: 20 },
    ];
    expect(linePath(points)).toBe('M0 50 L100 20');
    expect(areaPath(points, 110)).toBe('M0 50 L100 20 L100 110 L0 110 Z');
  });

  it('measures the real drawn length, longer than the width for a sawtooth', () => {
    const saw = plotSeries(
      Array.from({ length: 90 }, (_, i) => (i % 2 ? 100 : 0)),
      BOX,
      'fromZero',
    );
    expect(pathLength(saw)).toBeGreaterThan(8000);
    expect(
      pathLength([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
      ]),
    ).toBe(5);
  });
});

describe('labels', () => {
  it('peak is the biggest bucket above zero, null when nothing', () => {
    expect(peakIndex([0, 3, 9, 9, 1])).toBe(2);
    expect(peakIndex([0, 0])).toBeNull();
  });

  it('labels first, middle and last, once each', () => {
    expect(axisLabelIndices(30)).toEqual([0, 14, 29]);
    expect(axisLabelIndices(2)).toEqual([0, 1]);
    expect(axisLabelIndices(1)).toEqual([0]);
    expect(axisLabelIndices(0)).toEqual([]);
  });

  it('formats day and month bucket keys', () => {
    expect(axisLabel('2026-11-17')).toBe('17 Nov');
    expect(axisLabel('2026-11')).toBe('Nov 2026');
    expect(shortDay('2026-12-05')).toBe('5 Dec');
    expect(shortMonth(0)).toBe('Jan');
    expect(shortMonth(-1)).toBe('Dec');
    expect(shortMonth(12)).toBe('Jan');
  });

  it('a range label for every range, short enough for one track', () => {
    for (const range of TREND_RANGES) expect(HISTORY_RANGE_SHORT[range].length).toBeLessThan(4);
    expect(bucketWord('quarter')).toBe('day');
    expect(bucketWord('year')).toBe('month');
  });

  it('the day heading carries the year only when it is not this one', () => {
    expect(dayHeading('2026-12-16', '2026-12-16')).toBe('16 December');
    expect(dayHeading('2025-12-16', '2026-01-02')).toBe('16 December 2025');
  });
});
