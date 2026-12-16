/**
 * AiBlocks — how each kind of chat message is drawn (3.1).
 *
 *   UserBubble    what was asked, right-aligned, a light ink bubble
 *   AnswerCard    one answer: its sentences and its breakdown in one `Card`
 *   SummaryBody   up to three stats, mini bars, rows, notes — inside a card
 *   SummaryCard   a summary on its own card (the same body)
 *   Typing        three dots, and how much of the log is being read
 *   ErrorAnswer   one sentence, and `Try again`
 *
 * ── AN ANSWER IS ONE CARD ─────────────────────────────────────────────────
 *
 * 3.0 opened every answer with a green `AI COACH` kicker and floated the text on
 * the page with the numbers in a separate glass card. The mockup draws one card
 * per answer — sentence first, breakdown under it — and that is what an answer
 * is: a reply, not a reply and an attachment. Which blocks share a card is
 * `lib/aiChatLayout.groupAnswerBlocks`; the suggested-changes card stays its own
 * (`AiChangesCard`), because it is the one thing here that asks for a tap.
 *
 * ── THE BARS LIE DOWN ─────────────────────────────────────────────────────
 *
 * 3.0's bars stood up, 58 dp, with the label under each and the value over it —
 * twelve of them left three characters of label each. Now each bar is a row: the
 * name, its value on the right, and a 4 dp `ProgressBar` under them, scaled to
 * the largest (`barFractions`). The largest is in the accent, the rest at half
 * strength: one lit thing per card. Every value is tabular Manrope, and nothing
 * carries a colour the palette does not have.
 *
 * `trend: down` is muted and not red, for the reason `trending-down` is: the
 * model's rows are as often incomes as costs, and a fall is not an alarm.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';

import { TextButton } from './buttons';
import { Icon } from './Icon';
import { Card, ProgressBar } from './ui';
import { useMotionScale } from '../hooks/useMotionScale';
import { useT } from '../hooks/useT';
import type { SummaryBlock } from '../lib/ai/aiSchema';
import { barFractions, compactValue } from '../lib/aiChatLayout';
import { rgba } from '../lib/theme';
import type { ChatBlock, ChangesChatBlock } from '../state/aiStore';
import { fonts, palette, radius, soft } from '../theme/tokens';

const BODY = { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22 } as const;
const NUM = { fontFamily: fonts.num, fontVariant: ['tabular-nums' as const] };

export function UserBubble({ text }: { text: string }) {
  return (
    <View style={{ alignSelf: 'flex-end', maxWidth: '82%' }}>
      <View
        style={{
          backgroundColor: 'rgba(236,241,238,0.1)',
          borderRadius: 20,
          borderBottomRightRadius: 6,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        <Text maxFontSizeMultiplier={1.3} style={[BODY, { color: palette.ink }]}>
          {text}
        </Text>
      </View>
    </View>
  );
}

/** A paragraph of an answer, bare — it sits inside the answer's card. */
export function TextAnswer({ text }: { text: string }) {
  return (
    <Text maxFontSizeMultiplier={1.3} style={[BODY, { color: palette.ink }]}>
      {text}
    </Text>
  );
}

/** Consecutive text and summary blocks of one answer, in one card. */
export function AnswerCard({
  blocks,
}: {
  blocks: readonly Exclude<ChatBlock, ChangesChatBlock>[];
}) {
  return (
    <Card padding={16} style={{ gap: 14 }}>
      {blocks.map((block, index) =>
        block.type === 'text' ? (
          <TextAnswer key={index} text={block.text} />
        ) : (
          <SummaryBody key={index} block={block} />
        ),
      )}
    </Card>
  );
}

/** A summary on a card of its own. */
export function SummaryCard({ block }: { block: SummaryBlock }) {
  return (
    <Card padding={16}>
      <SummaryBody block={block} />
    </Card>
  );
}

/** The heading over a summary: 15 px semibold ink, not a green kicker. */
function SummaryTitle({ children }: { children: string }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      accessibilityRole="header"
      style={{ fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 20, color: palette.ink }}
    >
      {children}
    </Text>
  );
}

export function SummaryBody({ block }: { block: SummaryBlock }) {
  const bars = block.bars ? barFractions(block.bars.map((bar) => bar.value)) : null;
  return (
    <View style={{ gap: 14 }}>
      {block.title ? <SummaryTitle>{block.title}</SummaryTitle> : null}

      {block.stats ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {block.stats.map((stat) => (
            <View key={stat.label} style={{ flex: 1, minWidth: 0 }}>
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={{
                  fontFamily: fonts.ui,
                  fontSize: 12.5,
                  lineHeight: 16,
                  color: palette.inkMuted,
                }}
              >
                {stat.label}
              </Text>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[
                  NUM,
                  { fontFamily: fonts.numBold, fontSize: 18, lineHeight: 24, color: palette.ink },
                ]}
              >
                {stat.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {block.bars && bars ? (
        <View style={{ gap: 10 }}>
          {block.bars.map((bar, index) => {
            const top = index === bars.top;
            return (
              <View
                key={`${bar.label}-${index}`}
                accessible
                accessibilityLabel={`${bar.label}, ${compactValue(bar.value)}`}
                style={{ gap: 6 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={{
                      flex: 1,
                      fontFamily: fonts.uiMedium,
                      fontSize: 14,
                      lineHeight: 18,
                      color: palette.ink,
                    }}
                  >
                    {bar.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[NUM, { fontSize: 14, lineHeight: 18, color: palette.ink }]}
                  >
                    {compactValue(bar.value)}
                  </Text>
                </View>
                <ProgressBar
                  fraction={bars.fractions[index] ?? 0}
                  over={false}
                  color={top ? palette.acc : rgba(palette.acc, 0.5)}
                />
              </View>
            );
          })}
        </View>
      ) : null}

      {block.rows ? (
        <View style={{ borderRadius: radius.inner, backgroundColor: soft.fill }}>
          {block.rows.map((row, index) => (
            <View
              key={`${row.label}-${index}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 12,
                paddingVertical: 10,
                gap: 8,
                borderTopWidth: index > 0 ? 1 : 0,
                borderTopColor: palette.hairline,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.uiMedium,
                    fontSize: 14,
                    lineHeight: 18,
                    color: palette.ink,
                  }}
                >
                  {row.label}
                </Text>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[NUM, { fontSize: 13, lineHeight: 18, color: palette.inkMuted }]}
                >
                  {row.value}
                </Text>
              </View>
              {row.trend === 'up' || row.trend === 'down' ? (
                <Icon
                  name={row.trend === 'up' ? 'trending-up' : 'trending-down'}
                  size={14}
                  color={row.trend === 'up' ? palette.acc : palette.inkMuted}
                />
              ) : null}
              {row.delta ? (
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}
                  style={[
                    NUM,
                    {
                      minWidth: 48,
                      textAlign: 'right',
                      fontSize: 13,
                      lineHeight: 18,
                      color: row.trend === 'up' ? palette.acc : palette.inkMuted,
                    },
                  ]}
                >
                  {row.delta}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {block.notes ? (
        <View style={{ gap: 6 }}>
          {block.notes.map((note, index) => (
            <View key={index} style={{ flexDirection: 'row' }}>
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  marginTop: 8,
                  marginRight: 10,
                  backgroundColor: palette.acc,
                }}
              />
              <Text
                maxFontSizeMultiplier={1.3}
                style={{
                  flex: 1,
                  fontFamily: fonts.ui,
                  fontSize: 14,
                  lineHeight: 20,
                  color: palette.inkMuted,
                }}
              >
                {note}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** One dot, lifting on a 1.2 s cycle a third of a beat after the one before it. */
function Dot({ delay }: { delay: number }) {
  const scale = useMotionScale();
  const v = useRef(new Animated.Value(scale === 0 ? 1 : 0)).current;
  useEffect(() => {
    if (scale === 0) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration: 240,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(720 - delay),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [delay, scale, v]);
  // Built once: the chat re-renders while it streams, and a fresh interpolation
  // node per render makes the dot detach and re-attach its native graph.
  const nodes = useMemo(
    () => ({
      opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
      rise: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }),
    }),
    [v],
  );
  return (
    <Animated.View
      style={{
        width: 6,
        height: 6,
        marginHorizontal: 2.5,
        borderRadius: 3,
        backgroundColor: palette.acc,
        opacity: nodes.opacity,
        transform: [{ translateY: nodes.rise }],
      }}
    />
  );
}

export function Typing({ caption }: { caption: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View
        style={{
          height: 36,
          paddingHorizontal: 14,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: soft.edge,
          backgroundColor: soft.fill,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Dot delay={0} />
        <Dot delay={160} />
        <Dot delay={320} />
      </View>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{
          marginLeft: 12,
          flexShrink: 1,
          fontFamily: fonts.ui,
          fontSize: 13,
          lineHeight: 18,
          color: palette.inkMuted,
        }}
      >
        {caption}
      </Text>
    </View>
  );
}

/** One sentence of what went wrong, and — on the last one only — `Try again`. */
export function ErrorAnswer({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <Card padding={16} style={{ gap: 4 }}>
      <Text maxFontSizeMultiplier={1.3} style={[BODY, { color: palette.inkMuted }]}>
        {text}
      </Text>
      {onRetry ? (
        <TextButton label={t('Try again')} tone="accent" align="start" onPress={onRetry} />
      ) : null}
    </Card>
  );
}
