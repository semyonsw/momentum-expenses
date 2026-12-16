/**
 * The 3.1 redesign's building blocks — what every redone screen is composed of.
 *
 *   Card            the one surface: a soft ink fill, a 1 dp edge, corner 20
 *   SectionHeading  a 17 px heading with an optional caption on the right
 *   IconTile        40 × 40, corner 14: a category's emoji or an action's glyph
 *   ListRow         tile · title (+ subtitle) · value · ›  — min 56, a hairline under
 *   ProgressBar     4–6 dp, with an optional "today" tick and a coral over state
 *   Segmented       2–5 options in one track; the chosen one is a FILLED light pill
 *   Chip            a 40 dp labelled pill — an account, a filter, `+ Account`
 *
 * Buttons are in `buttons.tsx`; the two headers in `ScreenHeader.tsx` and
 * `SectionTopBar.tsx`; the bar in `NavBar.tsx`.
 *
 * ── THE RULES THESE ENCODE ────────────────────────────────────────────────
 *
 * • A row that OPENS something ends in a › — `ListRow` draws it exactly when it
 *   has an `onPress`, so a row cannot look tappable and not be, or the reverse.
 * • Selected is FILLED, unselected is not — `Segmented` and `Chip` both put the
 *   chosen option on a solid light pill with dark text. Colour alone is not a
 *   state: a theme whose accent is close to its neighbour's grey would erase it.
 * • Everything a thumb can hit is ≥ 44 dp (`touchMin`), drawn or by slop.
 * • No long-press-only action: nothing here takes `onLongPress`. A hold may be a
 *   shortcut in a screen, but whatever it does must also be a visible button.
 *
 * Category glyphs are the user's own emoji and are DATA (`money.ts`): `IconTile`
 * draws one inside the tile rather than replacing it with a line icon, so the
 * tiles look designed without a migration of anybody's categories.
 *
 * Styles are objects with the `typeScale` tokens rather than classNames wherever a
 * value is computed (a tint, a fraction), and classes nowhere — a component that
 * mixes the two is a component whose final style nobody can read off the page.
 */

import { useState, type ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { rgba } from '../lib/theme';
import { danger, fonts, palette, radius, soft, tint, touchMin, typeScale } from '../theme/tokens';
import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';
import { SlidingThumb } from './SlidingThumb';

/** The segmented pill's landing: a slight overshoot, less than a pop. */
const THUMB_CURVE = [0.34, 1.2, 0.64, 1] as const;

/** The light fill of a chosen option, and the dark text on it. */
const SELECTED_FILL = palette.ink;
const SELECTED_TEXT = '#06120A';

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

/**
 * The one surface: `soft.fill` with a `soft.edge`, corner 20, 14 or 16 of
 * padding. `tone="accent"` is the lit version (the theme's c2 at 14% with a 32%
 * edge) for the ONE card on a screen that is currently the answer.
 *
 * With `onPress` the whole card is one button, and it then needs an
 * `accessibilityLabel` that says what opening it does — the card's contents are
 * several texts a screen reader would otherwise read as a list.
 */
export function Card({
  children,
  padding = 14,
  tone = 'default',
  onPress,
  accessibilityLabel,
  style,
}: {
  children: ReactNode;
  padding?: 14 | 16;
  tone?: 'default' | 'accent';
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const surface: ViewStyle = {
    borderRadius: radius.card,
    borderWidth: 1,
    padding,
    backgroundColor: tone === 'accent' ? tint(0.14) : soft.fill,
    borderColor: tone === 'accent' ? tint(0.32) : soft.edge,
  };
  if (!onPress) return <View style={[surface, style]}>{children}</View>;
  return (
    <BubblePressable
      onPress={onPress}
      radius={radius.card}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [pressedStyle(state), surface, style]}
    >
      {children}
    </BubblePressable>
  );
}

/* ------------------------------------------------------------------ */
/* SectionHeading                                                      */
/* ------------------------------------------------------------------ */

/**
 * `Where it went ··········· December`. A 17 px semibold heading and an
 * optional 13 px muted caption on the same baseline. Not a button: a heading
 * that opens something is a `ListRow` or a `SecondaryButton` beside it.
 */
export function SectionHeading({
  title,
  caption,
  style,
}: {
  title: string;
  caption?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
          paddingBottom: 6,
        },
        style,
      ]}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.3}
        style={[typeScale.h2, { color: palette.ink, flexShrink: 1 }]}
      >
        {title}
      </Text>
      {caption ? (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[typeScale.label, { fontFamily: fonts.ui, color: palette.inkMuted }]}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* IconTile                                                            */
/* ------------------------------------------------------------------ */

/**
 * 40 × 40 (48 for a page's own mark), corner 14, holding ONE of:
 *
 *   glyph   a category's or account's emoji — user data, drawn as-is
 *   icon    a line glyph from `Icon`, stroked in `color`
 *
 * `color` also tints the tile: its wash is that colour at 12%. Without one the
 * tile is the neutral `soft.fillStrong` and an icon is `inkSoft`. Decorative to
 * a screen reader: the row beside it says the name.
 */
export function IconTile({
  glyph,
  icon,
  color,
  size = 40,
}: {
  glyph?: string;
  icon?: IconName;
  color?: string;
  size?: 40 | 48;
}) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: radius.inner,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color ? rgba(color, 0.12) : soft.fillStrong,
        flex: 0,
      }}
    >
      {icon ? (
        <Icon name={icon} size={size === 48 ? 24 : 20} color={color ?? palette.inkSoft} />
      ) : glyph ? (
        <Text
          // An emoji at a fixed size: it is a picture, and a picture that grows
          // with the font scale pushes the row's text off its edge.
          allowFontScaling={false}
          style={{ fontSize: size === 48 ? 24 : 20, lineHeight: size === 48 ? 30 : 26 }}
        >
          {glyph}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* ListRow                                                             */
/* ------------------------------------------------------------------ */

/**
 * One line of a list.
 *
 *   [tile]  Title                        value  ›
 *           subtitle (or `children`, e.g. a ProgressBar)
 *
 * `leading` is an `IconTile` built from `glyph` / `icon` / `color`, or anything
 * passed as `leading`. `value` is a number or a short fact on the right, in
 * Manrope; `valueTone` colours it (`accent` for money in, `coral` for over).
 * `onPress` makes the whole row the button AND adds the › — see the file header.
 * `divider` (default on) is the hairline under it; turn it off on the last row
 * of a card.
 */
export function ListRow({
  title,
  subtitle,
  value,
  valueTone = 'default',
  glyph,
  icon,
  color,
  leading,
  right,
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  divider = true,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  valueTone?: 'default' | 'accent' | 'coral' | 'muted';
  glyph?: string;
  icon?: IconName;
  color?: string;
  /** Instead of the tile — a checkbox, a date column. */
  leading?: ReactNode;
  /** Instead of `value` — a `Toggle`, a `SecondaryButton`. */
  right?: ReactNode;
  /** Under the title, in place of `subtitle` — a `ProgressBar` and its note. */
  children?: ReactNode;
  onPress?: () => void;
  /** Spoken; defaults to "title, subtitle, value". */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  divider?: boolean;
}) {
  const tile =
    leading ?? (glyph || icon ? <IconTile glyph={glyph} icon={icon} color={color} /> : null);
  const valueColor =
    valueTone === 'accent'
      ? palette.acc
      : valueTone === 'coral'
        ? danger
        : valueTone === 'muted'
          ? palette.inkMuted
          : palette.ink;
  const row: ViewStyle = {
    minHeight: 56,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: divider ? 1 : 0,
    borderBottomColor: palette.hairline,
  };
  const body = (
    <>
      {tile}
      <View style={{ flex: 1, minWidth: 0, gap: children ? 6 : 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[typeScale.body, { fontFamily: fonts.uiMedium, color: palette.ink, flex: 1 }]}
          >
            {title}
          </Text>
          {value != null && !right ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.num,
                fontSize: 15,
                lineHeight: 20,
                fontVariant: ['tabular-nums'],
                color: valueColor,
              }}
            >
              {value}
            </Text>
          ) : null}
        </View>
        {children ??
          (subtitle ? (
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={[typeScale.label, { fontFamily: fonts.ui, color: palette.inkMuted }]}
            >
              {subtitle}
            </Text>
          ) : null)}
      </View>
      {right}
      {onPress ? <Icon name="chevron-right" size={16} color={palette.inkFaint} /> : null}
    </>
  );
  if (!onPress) return <View style={row}>{body}</View>;
  return (
    <BubblePressable
      onPress={onPress}
      radius={0}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      style={(state) => [pressedStyle(state), row]}
    >
      {body}
    </BubblePressable>
  );
}

/* ------------------------------------------------------------------ */
/* ProgressBar                                                         */
/* ------------------------------------------------------------------ */

/**
 * A thin bar: `fraction` of it filled (clamped to the track), on `soft.track`.
 *
 *   tick   0–1: the "today" line across the bar — how much of the period has
 *          passed, so a budget at 40% on the 20th reads as ahead, not as fine
 *   over   paint the whole fill coral. Defaults to `fraction > 1`: past the line
 *          the user drew is the one fact here worth the second hue
 *   color  the fill below 100% — a category's colour, or `acc` by default
 *
 * Not focusable: the row it sits in says the numbers in words.
 */
export function ProgressBar({
  fraction,
  tick,
  over,
  color,
  height = 4,
}: {
  fraction: number;
  tick?: number;
  over?: boolean;
  color?: string;
  height?: 4 | 5 | 6;
}) {
  const isOver = over ?? fraction > 1;
  const filled = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const tickAt = tick == null || !Number.isFinite(tick) ? null : Math.max(0, Math.min(1, tick));
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: soft.track,
        // Not clipped: the tick stands 3 dp proud of the bar on each side.
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${(isOver ? 1 : filled) * 100}%`,
          borderRadius: height / 2,
          backgroundColor: isOver ? danger : (color ?? palette.acc),
        }}
      />
      {tickAt != null ? (
        <View
          style={{
            position: 'absolute',
            left: `${tickAt * 100}%`,
            top: -3,
            bottom: -3,
            width: 2,
            marginLeft: -1,
            borderRadius: 1,
            backgroundColor: soft.tick,
          }}
        />
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Segmented                                                           */
/* ------------------------------------------------------------------ */

/**
 * Two to five options, all visible, exactly one chosen.
 *
 * The chosen one sits on a FILLED light pill (ink, dark text, semibold); the
 * rest are `inkSoft` on the track. The pill slides between them — the change is
 * a change of position, and the pane says where it went. Rejected: 3.0's tinted
 * thumb with accent text — on the lime and aurora themes "tinted green with green
 * text" and "plain with grey text" were 1.3:1 apart.
 *
 *   size   `regular` 44 tall on a soft track (`Day · Calendar · Categories`,
 *          `Expense · Income`); `compact` 36 on an outlined track, for a range
 *          picker under a chart (`1W 1M 3M 1Y All`) — still 44 to the thumb.
 *
 * Same props as 3.0's `Segmented` (`primitives.tsx` re-exports this one).
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'regular',
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  size?: 'regular' | 'compact';
}) {
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => option.value === value);
  const compact = size === 'compact';
  const height = compact ? 36 : touchMin;
  const inset = compact ? 3 : 4;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width - (compact ? 2 : 0))}
      style={{
        height,
        flexDirection: 'row',
        padding: inset,
        borderRadius: 9999,
        backgroundColor: compact ? 'transparent' : soft.fillStrong,
        borderWidth: compact ? 1 : 0,
        borderColor: palette.hairline,
      }}
    >
      <SlidingThumb
        index={index < 0 ? null : index}
        count={options.length}
        trackWidth={width}
        inset={inset}
        duration={320}
        bezier={THUMB_CURVE}
        style={{ borderRadius: 9999, backgroundColor: SELECTED_FILL }}
      />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <BubblePressable
            key={option.value}
            onPress={() => onChange(option.value)}
            radius="pill"
            hitSlop={compact ? { top: 4, bottom: 4 } : undefined}
            bubbleColor={selected ? SELECTED_TEXT : palette.acc}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={(state) => [
              pressedStyle(state),
              { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
            ]}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={{
                fontFamily: selected ? fonts.uiSemibold : fonts.uiMedium,
                fontSize: compact ? 13 : 14,
                lineHeight: 18,
                color: selected ? SELECTED_TEXT : palette.inkSoft,
                fontVariant: ['tabular-nums'],
              }}
            >
              {option.label}
            </Text>
          </BubblePressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Chip                                                                */
/* ------------------------------------------------------------------ */

/**
 * A 40 dp labelled pill, 44 to the thumb.
 *
 *   selected  the FILLED light pill with dark text (`Cash` when Cash is shown);
 *             unselected is a soft fill with `inkSoft` text
 *   variant   `dashed` — the "add one" chip (`+ Account`): no fill, a dashed
 *             edge, and a `+` before the label
 *   glyph     an emoji before the label (an account's, a category's)
 *   icon      a line glyph before the label
 *
 * `selected` is announced (`accessibilityState`), so a row of chips used as a
 * single choice reads as one; pass it as `undefined` for a chip that is an
 * action rather than an option.
 */
export function Chip({
  label,
  onPress,
  selected,
  variant = 'default',
  glyph,
  icon,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  variant?: 'default' | 'dashed';
  glyph?: string;
  icon?: IconName;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const on = selected === true;
  const dashed = variant === 'dashed';
  const color = on ? SELECTED_TEXT : palette.inkSoft;
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      hitSlop={{ top: 2, bottom: 2 }}
      bubbleColor={on ? SELECTED_TEXT : palette.acc}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected: on }}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      style={(state) => [
        pressedStyle(state),
        {
          height: 40,
          maxWidth: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingLeft: glyph || icon || dashed ? 12 : 14,
          paddingRight: 14,
          borderRadius: 9999,
        },
        on
          ? { backgroundColor: SELECTED_FILL }
          : dashed
            ? { borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(236,241,238,0.28)' }
            : { backgroundColor: soft.fillStrong },
      ]}
    >
      {dashed ? <Icon name="plus" size={16} color={color} /> : null}
      {icon && !dashed ? <Icon name={icon} size={18} color={color} /> : null}
      {glyph ? (
        <Text allowFontScaling={false} style={{ fontSize: 16, lineHeight: 20 }}>
          {glyph}
        </Text>
      ) : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={{
          flexShrink: 1,
          fontFamily: on ? fonts.uiSemibold : fonts.uiMedium,
          fontSize: 14,
          lineHeight: 18,
          color,
        }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}
