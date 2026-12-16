/**
 * DayPicker — a month of squares you tap one of.
 *
 *   ‹   September 2026   ›
 *    П  В  С  Ч  П  С  В
 *          1  2  3  4  5
 *    6  7  8  9 10 11 12
 *   13 14 15 16 17 18 19   ← 13 is today, 14 is picked
 *
 * ── WHY A GRID AND NOT ‹ TODAY › ──────────────────────────────────────────
 *
 * The two things this is used for are "a task for tomorrow" and "this habit
 * starts on the first of the month", and only the first of those is near today.
 * A pair of chevrons stepping one day at a time answers the first well and makes
 * the second twelve taps; a month answers both in one, and it is the same shape
 * the task detail screen and the training calendar already draw — so it is not a
 * new thing to learn, it is a familiar thing that is now tappable.
 *
 * ── IT GOES FORWARD, UNLIKE EVERY OTHER CALENDAR IN THIS APP ──────────────
 *
 * The day pager on the tasks screen refuses to walk into tomorrow, and that
 * refusal is right there: there is nothing to tick in the future and a screen
 * offering to let you tick it would be offering to lie. This is the opposite
 * kind of control. It picks a day for something that has not happened yet — a
 * one-day task for tomorrow is the whole reason that shape exists — so the
 * future is exactly what it is for, and every day in it is tappable.
 *
 * Padded at the start only, like every other calendar here: a trailing pad draws
 * squares for days that are not in the month.
 */

import { useState } from 'react';
import { Text, View } from 'react-native';

import { SecondaryButton } from './buttons';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import {
  dayKey,
  formatMonth,
  monthNames,
  parseDay,
  weekdayIndex,
  weekdayInitials,
} from '../lib/days';
import { tap } from '../lib/feedback';
import { useLanguage, useT } from '../hooks/useT';
import { fonts, palette, typeScale } from '../theme/tokens';

/** `Nov` — a neighbouring month's name, for the button that goes there. */
function shortName(year: number, month: number): string {
  const at = new Date(year, month, 1);
  return (monthNames()[at.getMonth()] ?? '').slice(0, 3);
}

interface DayPickerProps {
  /** The day currently chosen, `YYYY-MM-DD`. */
  value: string;
  onChange: (day: string) => void;
}

export function DayPicker({ value, onChange }: DayPickerProps) {
  const lang = useLanguage();
  const t = useT();
  const today = dayKey(new Date());
  const anchor = parseDay(value) ?? new Date();
  const [cursor, setCursor] = useState({
    year: anchor.getFullYear(),
    month: anchor.getMonth(),
  });

  const step = (delta: number) => {
    tap();
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const lead = weekdayIndex(new Date(cursor.year, cursor.month, 1));

  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      dayKey(new Date(cursor.year, cursor.month, i + 1)),
    ),
  ];
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <View>
      {/* The month's neighbours are NAMED on their buttons (`‹ Nov`, `Jan ›`):
          3.1 gives every button a word, and the word is the answer to "where
          does this go". */}
      <View className="flex-row items-center justify-between">
        <SecondaryButton
          label={shortName(cursor.year, cursor.month - 1)}
          icon="chevron-left"
          accessibilityLabel={t('The month before')}
          onPress={() => step(-1)}
        />
        <Text
          maxFontSizeMultiplier={1.3}
          style={[typeScale.h2, { color: palette.ink, fontVariant: ['tabular-nums'] }]}
        >
          {formatMonth(cursor.year, cursor.month, lang)}
        </Text>
        <SecondaryButton
          label={shortName(cursor.year, cursor.month + 1)}
          icon="chevron-right"
          accessibilityLabel={t('The month after')}
          onPress={() => step(1)}
        />
      </View>

      <View className="mt-sm flex-row">
        {weekdayInitials(lang).map((initial, index) => (
          <Text
            key={`${initial}${index}`}
            maxFontSizeMultiplier={1.2}
            style={[typeScale.micro, { flex: 1, textAlign: 'center', color: palette.inkMuted }]}
          >
            {initial}
          </Text>
        ))}
      </View>

      <View className="mt-xs">
        {weeks.map((week, index) => (
          <View key={index} className="flex-row">
            {week.map((day, position) => (
              <Cell
                key={day ?? `pad${index}-${position}`}
                day={day}
                selected={day === value}
                isToday={day === today}
                onPress={() => {
                  if (!day) return;
                  tap();
                  onChange(day);
                }}
              />
            ))}
            {week.length < 7
              ? Array.from({ length: 7 - week.length }, (_, i) => (
                  <View key={`tail${i}`} className="flex-1" />
                ))
              : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function Cell({
  day,
  selected,
  isToday,
  onPress,
}: {
  day: string | null;
  selected: boolean;
  isToday: boolean;
  onPress: () => void;
}) {
  if (day === null) return <View className="flex-1 p-[3px]" />;
  const number = Number(day.slice(8));

  return (
    <BubblePressable
      onPress={onPress}
      radius={8}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={day}
      style={pressedStyle}
      className="flex-1 p-[3px]"
    >
      <View
        className={[
          'aspect-square items-center justify-center rounded-[8px]',
          selected ? 'bg-green' : isToday ? 'border border-green-dim' : '',
        ].join(' ')}
      >
        <Text
          maxFontSizeMultiplier={1.2}
          style={{
            fontFamily: selected ? fonts.numBold : fonts.num,
            fontSize: 14,
            lineHeight: 18,
            fontVariant: ['tabular-nums'],
            // On the c2 fill: `onAcc`, since ink vanishes on a light theme's c2.
            color: selected ? palette.onAcc : isToday ? palette.acc : palette.inkSoft,
          }}
        >
          {number}
        </Text>
      </View>
    </BubblePressable>
  );
}
