/**
 * SectionTopBar — the top of a section ROOT: `Finance`, `Settings` (3.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ Finance                     (✦ AI) (⟲ History)│
 *   └──────────────────────────────────────────────┘
 *
 * The section's name at page-title size on the left, and labelled pills on the
 * right. Nothing to go back to — the nav bar says where you are — so this is
 * `ScreenHeader` with the Back row folded away and its pills moved up beside the
 * title.
 *
 * ── EVERY ACTION IS A WORD ────────────────────────────────────────────────
 *
 * 3.0's corner was a row of 46 dp glyph circles with a 12.5 px caption under
 * each, and before that it was the circles alone. The captions helped, but a
 * row of identical circles still read as decoration first. A pill with the word
 * IN it is one thing to read, and it is the same control as a pushed screen's
 * `More` (`ScreenHeader.HeaderPill`), so the app has one corner button, not two.
 * Two pills fit beside a seven-letter title on a 360 dp phone; more than that
 * belongs in the screen.
 *
 * ── STILL A LAYER, NOT A STRIP IN THE FLOW ────────────────────────────────
 *
 * Absolutely positioned over the root's scroll, which pays `barInset.top` (76,
 * plus the status bar) in padding — the 3.0 contract, kept so the roots did not
 * all have to re-measure at once. The pane is the page colour, nearly opaque,
 * instead of glass: the mockups are flat, and a list sliding under a solid bar
 * reads as a list that scrolled, not as a hole in the header.
 */

import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '../hooks/useT';
import { barInset, fonts, gutter, palette, typeScale } from '../theme/tokens';
import type { IconName } from './Icon';
import { HeaderPill } from './ScreenHeader';

export interface TopBarAction {
  /** Stable across renders. */
  key: string;
  /** The visible word(s) — `AI coach`, `Accounts`. Also spoken, unless overridden. */
  label: string;
  onPress: () => void;
  /** A glyph before the word. */
  icon?: IconName;
  /** A fuller spoken name — `Open the AI coach`. */
  accessibilityLabel?: string;
  /**
   * `accent` draws the theme's tint and `acc` text: the assistant's entry when a
   * key is connected and it is ready to answer. One per bar at most.
   */
  tone?: 'default' | 'accent';
}

interface SectionTopBarProps {
  /** The section's name: `Finance`, `Settings`. 30 px Manrope bold. */
  title: string;
  /** A short muted line under the title. Rarely wanted on a root. */
  subtitle?: string;
  /** Pills, left to right, BEFORE `History`. */
  actions?: readonly TopBarAction[];
  /**
   * `History`, always the rightmost pill. Its own prop rather than an entry in
   * `actions` because every section that has a past puts it in the same place,
   * and an array is a place to put it in the middle by accident.
   */
  onOpenHistory?: () => void;
  /** The spoken name of `History` — `Finance history`. */
  historyLabel?: string;
  /** Anything that is not a pill, after them. */
  trailing?: ReactNode;
}

/** The bar's own height below the status bar — `barInset.top`, by contract. */
const BAR = barInset.top;

export function SectionTopBar({
  title,
  subtitle,
  actions = [],
  onOpenHistory,
  historyLabel,
  trailing,
}: SectionTopBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();

  return (
    <View
      // `zIndex` rather than order in the tree: the bar is declared BEFORE the
      // scroll in every root, because that is the reading order of the file, and
      // without this the list would paint straight over it.
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        paddingTop: insets.top,
        backgroundColor: 'rgba(6,8,7,0.96)',
      }}
    >
      <View
        style={{
          height: BAR,
          paddingHorizontal: gutter,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
            style={[typeScale.pageTitle, { color: palette.ink }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: fonts.ui,
                fontSize: 13,
                lineHeight: 18,
                color: palette.inkMuted,
                fontVariant: ['tabular-nums'],
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {actions.map((action) => (
          <HeaderPill
            key={action.key}
            action={action}
            variant={action.tone === 'accent' ? 'accent' : 'fill'}
          />
        ))}

        {onOpenHistory ? (
          <HeaderPill
            action={{
              label: t('History'),
              icon: 'history',
              onPress: onOpenHistory,
              accessibilityLabel: historyLabel,
            }}
            variant="fill"
          />
        ) : null}

        {trailing}
      </View>
    </View>
  );
}
