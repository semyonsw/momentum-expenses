/**
 * The history's one chart, as numbers: where each point lands, the path it
 * draws, which buckets get an axis label — and the short words around it.
 *
 * 3.1 merged the history's two charts (spending, then balance, each 342 wide
 * and stacked) into ONE box with two lines: spending per bucket as a washed area
 * from zero, and the running balance as a thin ink line over it. Two lines on two
 * scales in one box is normally a lie about how they relate; here it is not,
 * because nothing is read ACROSS them — spending is read against its own zero,
 * the balance for its direction — and the legend names both. What one box buys is
 * the question the two stacked charts made you answer by scrolling: did the
 * balance drop on the days spending spiked.
 *
 * So the two series are scaled independently:
 *
 *   spending  `fromZero` — zero is the bottom of the box, because "nothing
 *             spent" is the finding a quiet day is, and an area needs a floor
 *   balance   `fit` — its own min to its own max, because the balance is read
 *             for DIRECTION and a 9,000-to-12,000 drift against zero is flat
 *
 * No numbers on the axis: the two lines would need two, and the summary line
 * under the chart and the two marked points (the peak, the end balance) say the
 * figures in words, which a screen reader can also reach.
 *
 * Everything here is pure, so the chart component only measures and paints.
 */

import { formatLongDay, formatShortDay } from './days';
import { bucketOf, type TrendRange } from './trends';

/** The range picker's labels: five short steps that fit one track on 360 dp. */
export const HISTORY_RANGE_SHORT: Record<TrendRange, string> = {
  week: '1W',
  month: '1M',
  quarter: '3M',
  year: '1Y',
  all: 'All',
};

/** Spoken names for the same five — `1M` is not a word a screen reader says well. */
export const HISTORY_RANGE_SPOKEN: Record<TrendRange, string> = {
  week: 'Last week',
  month: 'Last month',
  quarter: 'Last 3 months',
  year: 'Last year',
  all: 'All time',
};

export interface PlotPoint {
  x: number;
  y: number;
}

export interface PlotBox {
  width: number;
  /** y of the highest value. */
  top: number;
  /** y of the lowest (or of zero, `fromZero`). */
  bottom: number;
  /** Kept clear at both ends so an end dot is not cut in half. */
  inset?: number;
}

/**
 * Where each value lands. `fromZero` puts 0 on `bottom` and the max on `top`;
 * `fit` puts the min on `bottom`. A series with no spread draws level across the
 * middle (`fit`) or along the floor (`fromZero` at zero) rather than dividing by
 * zero.
 */
export function plotSeries(
  values: readonly number[],
  box: PlotBox,
  mode: 'fromZero' | 'fit',
): PlotPoint[] {
  if (values.length === 0) return [];
  const inset = box.inset ?? 0;
  const span = Math.max(0, box.width - inset * 2);
  const x = (index: number) =>
    values.length === 1 ? box.width / 2 : inset + (index * span) / (values.length - 1);
  const finite = values.map((value) => (Number.isFinite(value) ? value : 0));
  const max = Math.max(...finite);
  const min = mode === 'fromZero' ? Math.min(0, ...finite) : Math.min(...finite);
  const height = box.bottom - box.top;
  if (max === min) {
    const level = mode === 'fromZero' && max === 0 ? box.bottom : box.top + height / 2;
    return finite.map((_, index) => ({ x: x(index), y: level }));
  }
  return finite.map((value, index) => ({
    x: x(index),
    y: box.bottom - ((value - min) / (max - min)) * height,
  }));
}

/** Rounded to a tenth: an SVG path with seventeen decimals is noise. */
function r(value: number): number {
  return Math.round(value * 10) / 10;
}

/** `M x y L x y …` — the line through every point. Empty under two points. */
export function linePath(points: readonly PlotPoint[]): string {
  if (points.length < 2) return '';
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r(p.x)} ${r(p.y)}`).join(' ');
}

/** The line closed down to `baseline` — the wash under the spending. */
export function areaPath(points: readonly PlotPoint[], baseline: number): string {
  const line = linePath(points);
  if (line === '') return '';
  const first = points[0];
  const last = points[points.length - 1];
  return `${line} L${r(last.x)} ${r(baseline)} L${r(first.x)} ${r(baseline)} Z`;
}

/**
 * The drawn length of the line. The entrance reveals it through a dash exactly
 * this long, so a fixed guess (3.0's 1000) is never too short for a 90-day
 * sawtooth across a wide phone — the bug that left the end of a line undrawn.
 */
export function pathLength(points: readonly PlotPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return Math.ceil(total);
}

/** The biggest bucket above zero (the first, on a tie), or null when all are zero. */
export function peakIndex(values: readonly number[]): number | null {
  let best: number | null = null;
  values.forEach((value, index) => {
    if (value > 0 && (best === null || value > values[best])) best = index;
  });
  return best;
}

/** First, middle and last — three dates under a chart, never a wall of them. */
export function axisLabelIndices(count: number): number[] {
  if (count <= 0) return [];
  const last = count - 1;
  return [0, Math.floor(last / 2), last].filter((value, i, all) => all.indexOf(value) === i);
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * A bucket key under the chart: `2026-11-17` → `17 Nov`, `2026-11` → `Nov 2026`.
 * Mixed case, not 3.0's `17 NOV`: it sits beside sentence-case words now.
 */
export function axisLabel(key: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (day) return `${Number(day[3])} ${MONTHS_SHORT[Number(day[2]) - 1] ?? ''}`.trim();
  const month = /^(\d{4})-(\d{2})$/.exec(key);
  if (month) return `${MONTHS_SHORT[Number(month[2]) - 1] ?? ''} ${month[1]}`.trim();
  return key;
}

/** `day` or `month`: what one point of this range is — for "a day on average". */
export function bucketWord(range: TrendRange): 'day' | 'month' {
  return bucketOf(range);
}

/**
 * The day card's heading: `16 December` this year, `16 December 2025` before
 * it — the year only when it is not the obvious one.
 */
export function dayHeading(day: string, today: string): string {
  return day.slice(0, 4) === today.slice(0, 4) ? formatShortDay(day) : formatLongDay(day);
}

/** `15 Dec` — the label on a step button: where a tap takes you. */
export function shortDay(day: string): string {
  return axisLabel(day);
}

/** `Nov` — the label on a month step button. */
export function shortMonth(month: number): string {
  return MONTHS_SHORT[((month % 12) + 12) % 12];
}
