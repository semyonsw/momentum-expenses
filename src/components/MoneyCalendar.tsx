/**
 * MoneyCalendar — a month of spending (or of income) as squares, the second
 * view of the finance history (M4).
 *
 *   [ Expenses | Incomes ]
 *   ‹ Aug      September 2026      Oct ›
 *              171,400 AMD spent
 *   ┌ WHOLE MONTH · NOT ON ANY DAY ───────────┐
 *   │ (🏠 Rent · 150,000) (📱 Phone · 5,900)   │
 *   └─────────────────────────────────────────┘
 *    M    T    W    T    F    S    S
 *        ▢1   ▣2   ▤3   ▥4   ▦5   ▢6
 *         ·  2.4k  900  12k  152k   ·
 *   ┌ 5 September · 152,400 AMD · 2 amounts   Open this day ┐
 *
 * Every rule — what counts as spending, where whole-month amounts go, what the
 * four steps mean — is `lib/moneyCalendar.ts`; this draws it.
 *
 * Each square prints its spend in a COMPACT figure (`152k`) under the date,
 * because a heat grid alone answers "which day" and never "how much", and the
 * second question is the one that follows. The figure is an abbreviation, so a
 * tap names the exact sum (and the category that took most of it) in a line
 * under the grid, with `Open this day` for the full list — the history's own
 * day view, on that day. A tap does not jump straight there: reading three days'
 * totals in a row is the common case, and leaving the grid on every tap would
 * make it three round trips.
 *
 * 3.1 restyle: the switch is the Day view's compact `Segmented`, the month
 * steps say which month they land on (`‹ Aug`, `Oct ›` — no bare chevrons),
 * the whole-month strip is a card of `ListRow`s, and the two paragraphs under
 * the grid became the legend alone.
 *
 * The Expenses | Incomes switch is the trend's: the same words for the same
 * choice on the same screen. Local state, opening on expenses — the calendar
 * is a calendar of spending first, and switching it is a look, not a setting.
 *
 * Rejected: a per-square sheet (a sheet over a grid hides the grid you are
 * comparing against) and colouring the whole-month strip on the same scale
 * (rent would be the darkest thing on screen every month, which is the problem
 * the strip exists to solve).
 */

import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { BubblePressable } from './bubbles';
import { SecondaryButton } from './buttons';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { pressedStyle } from './motion';
import { Card, ListRow, Segmented } from './ui';
import { useLanguage, useT } from '../hooks/useT';
import { parseDay, weekdayInitials } from '../lib/days';
import { tap } from '../lib/feedback';
import {
  formatMoney,
  formatValue,
  type Amount,
  type Direction,
  type MoneyCategory,
} from '../lib/money';
import {
  compactMoney,
  describeSpendDay,
  moneyMonth,
  type SpendDay,
  type SpendLevel,
} from '../lib/moneyCalendar';
import { shortMonth } from '../lib/moneyHistoryChart';
import { fonts, greenSteps, heat, palette, touchMin, typeScale } from '../theme/tokens';
import type { ID } from '../types/models';

const MUTED = {
  fontFamily: fonts.ui,
  fontSize: 13,
  lineHeight: 18,
  color: palette.inkMuted,
  fontVariant: ['tabular-nums' as const],
};

export function MoneyCalendar({
  amounts,
  accountId,
  categories,
  currency,
  scale,
  today,
  day,
  onOpenDay,
}: {
  /** The whole log: the lib filters to the account. */
  amounts: readonly Amount[];
  /** The account the history was opened for. */
  accountId: ID;
  categories: readonly MoneyCategory[];
  currency: string;
  scale: number;
  today: string;
  /** The history's day: the calendar opens on its month. */
  day: string;
  /** `Open this day`: show that day in the history's day card. */
  onOpenDay: (day: string) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const [cursor, setCursor] = useState(() => {
    const at = parseDay(day) ?? parseDay(today) ?? new Date();
    return { year: at.getFullYear(), month: at.getMonth() };
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [direction, setDirection] = useState<Direction>('expense');
  const income = direction === 'income';

  const cal = useMemo(
    () => moneyMonth(amounts, cursor.year, cursor.month, today, accountId, lang, direction),
    [amounts, cursor, today, accountId, lang, direction],
  );
  const byId = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );
  const pickedCell = picked
    ? (cal.weeks.flat().find((cell) => cell.date === picked) ?? null)
    : null;
  const initials = weekdayInitials(lang);

  const step = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    setPicked(null);
  };

  const line = pickedCell
    ? describeSpendDay(
        pickedCell,
        currency,
        scale,
        lang,
        pickedCell.topCategoryId
          ? (byId.get(pickedCell.topCategoryId)?.name ?? t('Archived'))
          : null,
        direction,
      )
    : t('Tap a day for its amounts.');

  return (
    <>
      <Segmented
        size="compact"
        options={[
          { value: 'expense' as const, label: t('Expenses') },
          { value: 'income' as const, label: t('Incomes') },
        ]}
        value={direction}
        onChange={(value) => {
          setDirection(value);
          setPicked(null);
        }}
        accessibilityLabel={t('Expenses or incomes')}
      />

      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <MonthStep
          label={shortMonth(cursor.month - 1)}
          side="back"
          accessibilityLabel={t('The month before')}
          onPress={() => step(-1)}
        />
        <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[typeScale.h2, { color: palette.ink }]}
          >
            {cal.label}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={MUTED}>
            {income
              ? t('{total} received', { total: formatMoney(cal.total, currency, scale) })
              : t('{total} spent', { total: formatMoney(cal.total, currency, scale) })}
          </Text>
        </View>
        <MonthStep
          label={shortMonth(cursor.month + 1)}
          side="forward"
          accessibilityLabel={t('The month after')}
          onPress={() => step(1)}
        />
      </View>

      {/* Whole-month amounts: on no day, so above the days rather than on the 1st. */}
      {cal.whole.length > 0 ? (
        <Card style={{ marginTop: 12, paddingVertical: 4 }}>
          <Text maxFontSizeMultiplier={1.3} style={[MUTED, { paddingTop: 8 }]}>
            {t('Whole month, on no day')}
          </Text>
          {cal.whole.map((item, index) => {
            const category = byId.get(item.categoryId);
            return (
              <ListRow
                key={item.categoryId}
                glyph={category?.glyph ?? '•'}
                title={category?.name ?? t('Archived')}
                value={`${income ? '+' : '−'}${formatValue(item.total, scale)}`}
                valueTone={income ? 'accent' : 'default'}
                divider={index < cal.whole.length - 1}
              />
            );
          })}
        </Card>
      ) : null}

      <View style={{ marginTop: 16, flexDirection: 'row' }}>
        {initials.map((initial, index) => (
          <Text
            key={`${initial}${index}`}
            maxFontSizeMultiplier={1.2}
            style={[MUTED, { flex: 1, textAlign: 'center', color: palette.inkFaint }]}
          >
            {initial}
          </Text>
        ))}
      </View>

      <View style={{ marginTop: 4 }}>
        {cal.weeks.map((week, index) => (
          <View key={index} style={{ flexDirection: 'row' }}>
            {week.map((cell, position) => (
              <SpendCell
                key={cell.date ?? `pad${position}`}
                cell={cell}
                currency={currency}
                scale={scale}
                direction={direction}
                selected={cell.date !== null && cell.date === picked}
                onPress={() => {
                  if (!cell.date) return;
                  tap();
                  setPicked(cell.date);
                }}
              />
            ))}
            {/* Short last week rather than padded, like the task month. */}
            {week.length < 7
              ? Array.from({ length: 7 - week.length }, (_, i) => (
                  <View key={`tail${i}`} style={{ flex: 1 }} />
                ))
              : null}
          </View>
        ))}
      </View>

      <Card style={{ marginTop: 12, gap: 10 }}>
        <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, { color: palette.ink }]}>
          {cal.total === 0 && !pickedCell
            ? income
              ? t('No incomes this month.')
              : t('No spending this month.')
            : line}
        </Text>
        {pickedCell?.date ? (
          <SecondaryButton
            label={t('Open this day')}
            icon="calendar"
            onPress={() => onOpenDay(pickedCell.date as string)}
          />
        ) : null}
      </Card>

      <View style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text maxFontSizeMultiplier={1.3} style={MUTED}>
          {t('Less')}
        </Text>
        <View
          style={{
            flex: 1,
            height: 6,
            flexDirection: 'row',
            overflow: 'hidden',
            borderRadius: 9999,
          }}
        >
          {greenSteps().map((fill) => (
            <View key={fill} style={{ flex: 1, height: 6, backgroundColor: fill }} />
          ))}
        </View>
        <Text maxFontSizeMultiplier={1.3} style={MUTED}>
          {t('More')}
        </Text>
      </View>
    </>
  );
}

/** `‹ Aug` / `Oct ›`: a month step that says where it lands. */
function MonthStep({
  label,
  side,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  side: 'back' | 'forward';
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const back = side === 'back';
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        pressedStyle(state),
        {
          height: touchMin,
          minWidth: 64,
          paddingHorizontal: 6,
          marginLeft: back ? -6 : 0,
          marginRight: back ? 0 : -6,
          borderRadius: 9999,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: back ? 'flex-start' : 'flex-end',
          gap: 2,
        },
      ]}
    >
      {back ? <Icon name="chevron-left" size={16} color={palette.inkSoft} /> : null}
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 18, color: palette.inkSoft }}
      >
        {label}
      </Text>
      {back ? null : <Icon name="chevron-right" size={16} color={palette.inkSoft} />}
    </BubblePressable>
  );
}

function fillOf(level: SpendLevel, future: boolean): string {
  if (level > 0) return greenSteps()[level - 1];
  return future ? heat.quiet : heat.empty;
}

/**
 * One day: the date on top, the compact spend under it, on its step's fill.
 * 50 dp tall and a seventh of 328 wide — a target, unlike a year pixel.
 */
function SpendCell({
  cell,
  currency,
  scale,
  direction,
  selected,
  onPress,
}: {
  cell: SpendDay;
  currency: string;
  scale: number;
  direction: Direction;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useT();
  if (cell.day === null) return <View className="flex-1 p-[2px]" />;
  // The two top steps are close enough to a fill that text takes `onAcc`.
  const onFill = cell.level >= 3;
  const figure = compactMoney(cell.total, scale);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={
        direction === 'income'
          ? cell.total > 0
            ? t('{day}, {amount} received', {
                day: cell.day,
                amount: formatMoney(cell.total, currency, scale),
              })
            : t('{day}, nothing received', { day: cell.day })
          : cell.total > 0
            ? t('{day}, {amount} spent', {
                day: cell.day,
                amount: formatMoney(cell.total, currency, scale),
              })
            : t('{day}, nothing spent', { day: cell.day })
      }
      style={pressedStyle}
      className="flex-1 p-[2px]"
    >
      <View
        style={{
          height: 50,
          alignItems: 'center',
          paddingTop: 4,
          borderRadius: 10,
          backgroundColor: fillOf(cell.level, cell.isFuture),
          ...(selected
            ? { borderWidth: 1.5, borderColor: palette.ink }
            : cell.isToday
              ? { borderWidth: 1, borderColor: palette.acc }
              : {}),
        }}
      >
        <Text
          maxFontSizeMultiplier={1.1}
          style={{
            fontFamily: fonts.ui,
            fontSize: 12.5,
            lineHeight: 16,
            color: onFill ? palette.onAcc : palette.inkFaint,
          }}
        >
          {cell.day}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          style={{
            fontFamily: fonts.num,
            fontSize: 12.5,
            lineHeight: 16,
            color: onFill ? palette.onAcc : figure ? palette.ink : palette.inkFaint,
          }}
        >
          {figure || '·'}
        </Text>
      </View>
    </Pressable>
  );
}
