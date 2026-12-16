/**
 * NavBar — Finance · Add · Settings (3.1).
 *
 *   ┌───────────────────────────────────────────────┐
 *   │                    ( + )                      │  ← 56 dp gradient circle,
 *   │   ▣ Finance         Add          ⚙ Settings   │    26 dp proud of the bar
 *   └───────────────────────────────────────────────┘
 *
 * ── AN OPAQUE BAR, NOT A FLOATING PILL ────────────────────────────────────
 *
 * 3.0 floated a glass pill 14 dp off the bottom with a liquid blob sliding under
 * the lit item, and a separate round `+` floated above it at the right. Three
 * layers of chrome over the content's last row, two of them moving. The bar is
 * now one opaque strip, 76 tall, a hairline on top, flush with the bottom — the
 * mockups' — and the content stops above it instead of passing under it
 * (`barInset.bottom`).
 *
 * ── `Add` LIVES IN THE BAR ────────────────────────────────────────────────
 *
 * Writing an amount down is what the app is opened for, so its button is in
 * the one place that is on screen from both roots, under the thumb, labelled.
 * It is raised and filled so it cannot be mistaken for a third section: the two
 * sections are line glyphs that light up; `Add` is a button that opens the
 * keypad, and never "becomes" selected. The shell decides what it opens
 * (`AppShell` → `lib/quickCategory.quickAddTarget`), exactly where the old
 * floating `+` did.
 *
 * ── SELECTED IS A FILL, NOT ONLY A COLOUR ─────────────────────────────────
 *
 * The active section's glyph sits on a tinted 56 × 30 pill, its glyph and word
 * in `acc` and the word in semibold; the other is a bare glyph in `inkMuted`.
 * Three cues, so a theme whose accent is close to grey still says which one.
 *
 * Hidden under every pushed screen and while a sheet is up: it drops away in
 * 380 ms and comes back 160 ms after a root arrives, so the screen is there
 * before the chrome is. Reanimated, on the UI thread.
 */

import { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '../hooks/useT';
import type { SectionTab } from '../lib/sectionNav';
import { fonts, nav, palette, tint } from '../theme/tokens';
import { BubblePressable } from './bubbles';
import { GradientFill } from './buttons';
import { Icon, type IconName } from './Icon';
import { useOverlayOpen } from './overlay';

const GLYPH: Record<SectionTab, IconName> = {
  Expenses: 'wallet',
  Settings: 'settings',
};

/** The section's own name — printed under the glyph and spoken. Expenses as Finance. */
const LABEL: Record<SectionTab, string> = {
  Expenses: 'Finance',
  Settings: 'Settings',
};

/** Where a section's glyph pill starts, below the bar's top edge. */
const ITEM_TOP = 8;

const RISE = Easing.bezier(0.34, 1.2, 0.64, 1);
const DROP = Easing.bezier(0.5, 0, 0.75, 0);

interface NavBarProps {
  /** The roots, in bar order (`SECTIONS`): the first left of `Add`, the rest right. */
  sections: readonly SectionTab[];
  active: SectionTab;
  /**
   * False under a pushed screen. A sheet being up hides it too, but that is read
   * here rather than passed in: the overlay count is subscribed to by THIS
   * component, so a sheet opening re-renders the bar and not the shell.
   */
  visible: boolean;
  onSelect: (tab: SectionTab) => void;
  /** The raised `Add` — opens the amount editor. */
  onAdd: () => void;
}

function NavBarComponent({ sections, active, visible: onRoute, onSelect, onAdd }: NavBarProps) {
  const insets = useSafeAreaInsets();
  const t = useT();
  const overlayOpen = useOverlayOpen();
  const visible = onRoute && !overlayOpen;

  const shown = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    shown.value = visible
      ? withDelay(160, withTiming(1, { duration: 420, easing: RISE }))
      : withTiming(0, { duration: 380, easing: DROP });
  }, [shown, visible]);

  const barStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.value * 1.4),
    transform: [{ translateY: (1 - shown.value) * (nav.height + nav.addLift + 40) }],
  }));

  const [first, ...rest] = sections;

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      // Tall enough to hold the raised `Add` INSIDE its bounds: Android does not
      // deliver a touch to the part of a child that hangs outside its parent, so
      // a circle overflowing the bar would be dead along its top third. The strip
      // itself is drawn below that clearance; the clearance passes touches through.
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: nav.addLift + nav.height + insets.bottom,
        },
        barStyle,
      ]}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          top: nav.addLift,
          backgroundColor: nav.fill,
          borderTopWidth: 1,
          borderTopColor: palette.hairline,
        }}
      />
      <View
        pointerEvents="box-none"
        style={{
          marginTop: nav.addLift,
          height: nav.height,
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-around',
          paddingHorizontal: 32,
        }}
      >
        {first ? (
          <NavItem
            section={first}
            label={t(LABEL[first])}
            active={first === active}
            onSelect={onSelect}
          />
        ) : null}
        <AddButton label={t('Add')} spoken={t('Add an amount')} onPress={onAdd} />
        {rest.map((section) => (
          <NavItem
            key={section}
            section={section}
            label={t(LABEL[section])}
            active={section === active}
            onSelect={onSelect}
          />
        ))}
      </View>
    </Animated.View>
  );
}

/**
 * Memoised, and handed the section rather than a bound closure, so the items
 * only re-render when one of them changes state.
 */
export const NavBar = memo(NavBarComponent);

const NavItem = memo(function NavItem({
  section,
  label,
  active,
  onSelect,
}: {
  section: SectionTab;
  label: string;
  active: boolean;
  onSelect: (tab: SectionTab) => void;
}) {
  const color = active ? palette.acc : palette.inkMuted;
  return (
    <BubblePressable
      onPress={() => onSelect(section)}
      radius={18}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={{
        minWidth: 72,
        height: nav.height - 1,
        paddingTop: ITEM_TOP,
        alignItems: 'center',
        gap: 4,
      }}
    >
      <View
        style={{
          width: 56,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: active ? tint(0.16) : 'transparent',
        }}
      >
        <Icon name={GLYPH[section]} size={24} color={color} />
      </View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.15}
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={{
          fontFamily: active ? fonts.uiSemibold : fonts.uiMedium,
          fontSize: 12.5,
          lineHeight: 16,
          color,
        }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
});

/**
 * The raised `Add`: a 56 dp gradient circle in a 6 dp collar of the page
 * colour, so it reads as cut out of the bar rather than resting on it, and the
 * word under it at the same baseline as the two section names.
 */
function AddButton({
  label,
  spoken,
  onPress,
}: {
  label: string;
  spoken: string;
  onPress: () => void;
}) {
  const ring = nav.addSize + nav.ring * 2;
  return (
    <BubblePressable
      onPress={onPress}
      radius={18}
      bubbleColor={palette.onAcc}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      style={{
        minWidth: 72,
        // The circle's centre sits `addLift` above where a section glyph's top
        // is (8 dp into the bar); its collar adds `ring` all round.
        marginTop: ITEM_TOP - nav.addLift - nav.ring,
        alignItems: 'center',
      }}
    >
      <View
        style={{
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          backgroundColor: palette.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: nav.addSize,
            height: nav.addSize,
            borderRadius: nav.addSize / 2,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <GradientFill />
          <Icon name="plus" size={26} color={palette.onAcc} />
        </View>
      </View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.15}
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={{
          // Onto the section names' baseline: their label starts at
          // ITEM_TOP + 30 + 4; this one would start at the collar's foot.
          marginTop: ITEM_TOP + 34 - (ITEM_TOP - nav.addLift + nav.addSize + nav.ring),
          fontFamily: fonts.uiSemibold,
          fontSize: 12.5,
          lineHeight: 16,
          color: palette.ink,
        }}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}
