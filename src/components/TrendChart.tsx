/**
 * TrendChart — the history's one chart: spending as a washed area from zero,
 * the running balance as a thin ink line over it, three plain rules behind.
 *
 *   ● Spent per day   ━ Balance
 *   ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄━━━━●
 *        ●        ╱╲         ━━━━━━━━━
 *   ┄┄┄┄╱╲┄┄┄┄┄┄┄╱┄┄╲┄┄━━━━┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄
 *   ▁▁▁╱▒▒╲▁▁╱╲▁╱▒▒▒▒╲▁▁╱╲▁▁▁▁▁▁╱╲▁▁▁▁▁▁▁▁▁▁
 *   17 Nov            1 Dec            16 Dec
 *
 * ── WHY ONE CHART, AND WHY IT MEASURES ITSELF ─────────────────────────────
 *
 * 3.0 drew two charts, spending and then balance, each a fixed 342 × 160 box.
 * 342 plus the page's margins is wider than a 360 dp phone, so on the phone this
 * app actually runs on both charts ran off the right edge and the last week —
 * the week anybody opens a history for — was the part cut off. The box now takes
 * the width its parent gives it (`onLayout`) and draws nothing until it knows it,
 * which is one blank frame rather than one wrong one.
 *
 * Merging the two is the mockup's, and the reasons (why two scales in one box is
 * honest here, why there are no axis numbers) are with the arithmetic in
 * `lib/moneyHistoryChart.ts`. This file only measures and paints.
 *
 * Two marked points and no others: the spending peak (accent) and where the
 * balance ends (ink). 3.0 put a dot on every bucket, ninety of them for three
 * months, and a dot that every point has marks nothing.
 *
 * The legend is the screen's, not this component's: its words depend on the
 * direction and the bucket ("Received per month"), which the screen knows.
 */

import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import {
  areaPath,
  axisLabelIndices,
  linePath,
  pathLength,
  peakIndex,
  plotSeries,
} from '../lib/moneyHistoryChart';
import type { TrendPoint } from '../lib/trends';
import { fonts, palette } from '../theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The app's ease, `(.2,.8,.2,1)`. */
const EASING = Easing.bezier(0.2, 0.8, 0.2, 1);

/* The mockup's box: 134 tall, three rules at 46 / 88 / 130. */
const HEIGHT = 134;
const TOP = 10;
const BOTTOM = 130;
const RULES = [46, 88, 130];
/** Clear at both ends so the end dots are whole circles. */
const INSET = 4;

interface TrendChartProps {
  /** The area: one direction's total per bucket, oldest first. */
  points: readonly TrendPoint[];
  /** The line over it: the running balance over the same buckets. Optional. */
  balance?: readonly TrendPoint[];
  /** Under the chart, one per index from `axisLabelIndices` — the screen formats. */
  axisLabels?: readonly string[];
  /** The whole chart in one sentence: the peak and the end balance in words. */
  accessibilityLabel: string;
}

export function TrendChart({ points, balance, axisLabels, accessibilityLabel }: TrendChartProps) {
  const [width, setWidth] = useState(0);
  const draw = useSharedValue(0);

  const geometry = useMemo(() => {
    if (width <= 0 || points.length < 2) return null;
    const box = { width, top: TOP, bottom: BOTTOM, inset: INSET };
    const values = points.map((p) => p.value);
    const spend = plotSeries(values, box, 'fromZero');
    const bal =
      balance && balance.length === points.length
        ? plotSeries(
            balance.map((p) => p.value),
            { ...box, top: TOP + 2, bottom: BOTTOM - 8 },
            'fit',
          )
        : null;
    const peak = peakIndex(values);
    return {
      spendLine: linePath(spend),
      spendArea: areaPath(spend, BOTTOM),
      spendLength: pathLength(spend) + 2,
      balLine: bal ? linePath(bal) : '',
      balLength: bal ? pathLength(bal) + 2 : 0,
      balEnd: bal ? bal[bal.length - 1] : null,
      peak: peak === null ? null : spend[peak],
    };
  }, [balance, points, width]);

  /*
   * ON THE UI THREAD, as 3.0's was: the reveal is a dash offset run by
   * Reanimated, replayed whenever the series changes. The dash is the line's
   * measured length, not a guess — see `pathLength`.
   */
  useEffect(() => {
    if (points.length < 2) return;
    draw.value = 0;
    draw.value = withTiming(1, {
      duration: 900,
      easing: EASING,
      reduceMotion: ReduceMotion.Never,
    });
  }, [draw, points, balance]);

  const spendLength = geometry?.spendLength ?? 0;
  const balLength = geometry?.balLength ?? 0;
  const spendProps = useAnimatedProps(() => ({
    strokeDashoffset: spendLength * (1 - draw.value),
  }));
  const balProps = useAnimatedProps(() => ({
    strokeDashoffset: balLength * (1 - draw.value),
  }));

  if (points.length < 2) return null;
  const labelled = axisLabels ? axisLabelIndices(points.length) : [];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View
        style={{ height: HEIGHT }}
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {geometry ? (
          <Svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`}>
            <Defs>
              <LinearGradient id="historyWash" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={palette.c2} stopOpacity={0.34} />
                <Stop offset="1" stopColor={palette.c2} stopOpacity={0.02} />
              </LinearGradient>
              <LinearGradient id="historyLine" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={palette.c1} />
                <Stop offset="0.55" stopColor={palette.c2} />
                <Stop offset="1" stopColor={palette.c3} />
              </LinearGradient>
            </Defs>

            {RULES.map((y) => (
              <Path key={y} d={`M0 ${y}H${width}`} stroke={palette.hairline} strokeWidth={1} />
            ))}

            <Path d={geometry.spendArea} fill="url(#historyWash)" />
            <AnimatedPath
              d={geometry.spendLine}
              fill="none"
              stroke="url(#historyLine)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={geometry.spendLength}
              animatedProps={spendProps}
            />
            {geometry.balLine !== '' ? (
              <AnimatedPath
                d={geometry.balLine}
                fill="none"
                stroke={palette.ink}
                strokeOpacity={0.8}
                strokeWidth={1.3}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={geometry.balLength}
                animatedProps={balProps}
              />
            ) : null}

            {geometry.peak ? (
              <Circle cx={geometry.peak.x} cy={geometry.peak.y} r={3.5} fill={palette.acc} />
            ) : null}
            {geometry.balEnd ? (
              <Circle cx={geometry.balEnd.x} cy={geometry.balEnd.y} r={3.5} fill={palette.ink} />
            ) : null}
          </Svg>
        ) : null}
      </View>

      {axisLabels && labelled.length > 0 ? (
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={{
            marginTop: 6,
            flexDirection: 'row',
            justifyContent: labelled.length === 1 ? 'center' : 'space-between',
          }}
        >
          {labelled.map((index) => (
            <Text
              key={index}
              maxFontSizeMultiplier={1.2}
              style={{
                fontFamily: fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: palette.inkFaint,
                fontVariant: ['tabular-nums'],
              }}
            >
              {axisLabels[index] ?? ''}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The two-entry key above the chart: a gradient chip for the area, a short ink
 * rule for the balance. Words, not colours alone — the user's rule.
 */
export function TrendLegend({
  areaLabel,
  lineLabel,
}: {
  areaLabel: string;
  /** Absent when there is no balance line. */
  lineLabel?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View
          style={{ width: 12, height: 8, borderRadius: 2, backgroundColor: palette.acc }}
          importantForAccessibility="no"
        />
        <Text style={LEGEND_TEXT} maxFontSizeMultiplier={1.3}>
          {areaLabel}
        </Text>
      </View>
      {lineLabel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: palette.ink }}
            importantForAccessibility="no"
          />
          <Text style={LEGEND_TEXT} maxFontSizeMultiplier={1.3}>
            {lineLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const LEGEND_TEXT = {
  fontFamily: fonts.ui,
  fontSize: 13,
  lineHeight: 18,
  color: palette.inkMuted,
} as const;
