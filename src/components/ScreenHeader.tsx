/**
 * ScreenHeader — the top of every PUSHED screen (3.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                          (⋯ More)     │
 *   │                                              │
 *   │ [▣] Transport                                │  ← 30 px Manrope, a real title
 *   │     Cash · December                          │  ← subtitle, muted
 *   └──────────────────────────────────────────────┘
 *
 * ── WHY "‹ Back" AND NOT A CIRCLE ─────────────────────────────────────────
 *
 * 3.0 drew a 46 dp glass circle with a chevron in it, and a 13 px uppercase
 * kicker beside it for a title. The circle was the most-used control in the app
 * and the only one with no word on it; the kicker read as a breadcrumb, so a
 * screen had no name you could see from arm's length. Now the chevron carries
 * its word, and the screen's name is the largest text in the header — the
 * mockups' `<h1>`.
 *
 * ── THE RIGHT SIDE IS LABELLED PILLS, AT MOST TWO ─────────────────────────
 *
 * `More`, `Past chats`: outlined pills with an optional leading glyph and
 * always a word. Two is what fits beside `Back` on a 360 dp phone with the
 * words at 14 px; a third action belongs in the screen, not the corner. They
 * are NOT the screen's commit — that is the full-width `PrimaryButton` at the
 * foot (`buttons.tsx`). A `Save` up here is 600 dp of thumb travel from where
 * the hand is.
 *
 * In the flow, not floating: the header scrolls nothing under it, so it has no
 * glass and no inset contract — a screen just puts its ScrollView below it.
 *
 * 3.0's `kicker` prop is gone; its callers pass `title`. `action`/`iconAction`
 * (a single pill, a bare glyph) had no callers left and became `actions`.
 */

import type { ReactNode } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '../hooks/useT';
import { fonts, gutter, palette, soft, tint, touchMin, typeScale } from '../theme/tokens';
import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';

/** One labelled pill in a header's corner. */
export interface HeaderAction {
  /** Stable across renders. Defaults to the label. */
  key?: string;
  /** The visible word(s) — `More`, `Past chats`. Also spoken, unless overridden. */
  label: string;
  onPress: () => void;
  /** A glyph before the word. Never instead of it. */
  icon?: IconName;
  /** A fuller spoken name — `More for Transport`. */
  accessibilityLabel?: string;
}

interface ScreenHeaderProps {
  /** The screen's name, 30 px Manrope bold. Up to two lines, then an ellipsis. */
  title: string;
  /** One muted line under it — where, when, how many. */
  subtitle?: string;
  /** Draws `‹ Back`. Absent only on a screen that cannot be left this way. */
  onBack?: () => void;
  /** `Back` unless a screen has a better word (`Close`). */
  backLabel?: string;
  /** Labelled pills on the right of the Back row. At most two — see the header. */
  actions?: readonly HeaderAction[];
  /** Beside the title — an `IconTile size={48}` for a category's own page. */
  leading?: ReactNode;
  /** A hairline under the header, for content that scrolls right up to it. */
  bordered?: boolean;
  /** Under the title, inside the header — a `Segmented`, a search field. */
  children?: ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  backLabel,
  actions = [],
  leading,
  bordered = false,
  children,
}: ScreenHeaderProps) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const hasTopRow = onBack != null || actions.length > 0;

  return (
    <View
      style={{
        paddingTop: insets.top + 8,
        paddingHorizontal: gutter,
        paddingBottom: 12,
        backgroundColor: palette.bg,
        borderBottomWidth: bordered ? 1 : 0,
        borderBottomColor: palette.hairline,
      }}
    >
      {hasTopRow ? (
        <View
          style={{
            minHeight: touchMin,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          {onBack ? <BackButton label={backLabel ?? t('Back')} onPress={onBack} /> : <View />}
          {actions.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: 8, flexShrink: 1 }}>
              {actions.map((action) => (
                <HeaderPill key={action.key ?? action.label} action={action} variant="outline" />
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      <View
        style={{
          marginTop: hasTopRow ? 12 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
        }}
      >
        {leading}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={2}
            maxFontSizeMultiplier={1.2}
            style={[typeScale.pageTitle, { color: palette.ink }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.ui,
                fontSize: 14,
                lineHeight: 20,
                color: palette.inkMuted,
                fontVariant: ['tabular-nums'],
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {children}
    </View>
  );
}

/**
 * `‹ Back` — 44 tall, its chevron hanging 10 dp into the gutter so the WORD
 * lines up with the title under it, the way the mockups draw it.
 */
function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [
        pressedStyle(state),
        {
          height: touchMin,
          marginLeft: -10,
          paddingLeft: 6,
          paddingRight: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 4,
          borderRadius: 9999,
        },
      ]}
    >
      <Icon name="chevron-left" size={22} color={palette.inkSoft} />
      <Text
        maxFontSizeMultiplier={1.3}
        style={[PILL_TEXT, { fontSize: 15, color: palette.inkSoft }]}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

const PILL_TEXT: TextStyle = { fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 20 };

/**
 * A labelled pill for a header's corner — shared with `SectionTopBar`.
 *
 *   outline  a pushed screen's `More`: transparent, an 18% ink edge
 *   fill     a root's `History`: a soft ink fill, no edge
 *   accent   the theme's tint and `acc` text — `Ask AI` and nothing else
 *
 * 40 drawn and 44 touched, glyph 18, word 14 px.
 */
export function HeaderPill({
  action,
  variant,
}: {
  action: HeaderAction;
  variant: 'outline' | 'fill' | 'accent';
}) {
  const accent = variant === 'accent';
  const color = accent ? palette.acc : variant === 'fill' ? palette.ink : palette.inkSoft;
  const glyph = accent ? palette.acc : palette.inkSoft;
  return (
    <BubblePressable
      onPress={action.onPress}
      radius="pill"
      hitSlop={{ top: 2, bottom: 2 }}
      accessibilityRole="button"
      accessibilityLabel={action.accessibilityLabel ?? action.label}
      style={(state) => [
        pressedStyle(state),
        {
          height: 40,
          paddingLeft: action.icon ? 12 : 14,
          paddingRight: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: 9999,
        },
        variant === 'outline'
          ? { borderWidth: 1, borderColor: soft.outline }
          : accent
            ? { backgroundColor: tint(0.14) }
            : { backgroundColor: soft.fillStrong },
      ]}
    >
      {action.icon ? <Icon name={action.icon} size={18} color={glyph} /> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[PILL_TEXT, { color }]}>
        {action.label}
      </Text>
    </BubblePressable>
  );
}
