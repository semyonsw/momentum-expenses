/**
 * The four buttons of the 3.1 redesign — and the rule they exist to enforce:
 * EVERY BUTTON SAYS WHAT IT DOES, IN WORDS.
 *
 *   PrimaryButton     full-width gradient pill, 54 tall — the ONE commit a
 *                     screen has (`Save`, `Add expense to Transport`)
 *   SecondaryButton   an outlined pill — `Set budget`, `Past chats`, `Cancel`
 *   TextButton        a bare label at 44 — `Skip`, `Discard`, `Show 3 more`
 *   DangerTextButton  the same in coral — `Reset settings`, `Delete account`.
 *                     Opens the danger confirm; it never deletes on its own
 *
 * `label` is required on every one of them and is the visible text, not just
 * the spoken name. An icon is optional and always LEADS the word: the glyph says
 * what kind of thing, the word says which. Rejected: icon-only variants. The 3.0
 * corner of unlabelled circles was the single most-reported confusion, and a
 * component that can draw a bare glyph is a component somebody will use that way.
 *
 * ── ONE PRIMARY PER SCREEN ────────────────────────────────────────────────
 *
 * The gradient is the loudest thing the app can draw, so it is spent once per
 * screen, on the action the screen exists for, full width at the foot. A second
 * action on the same screen is a `SecondaryButton`. Nothing here can stop a
 * screen drawing two — but it is the first thing to look for in a review.
 *
 * ── SIZES ─────────────────────────────────────────────────────────────────
 *
 * 54 for the primary (the mockups' 52–56, on the spacing step `h-button`), 44 for
 * the rest — the touch floor (`touchMin`), never less. A compact secondary is the
 * same 44 target drawn 40 tall, with the difference made up in `hitSlop`.
 *
 * Text on the gradient is `onAcc`, not ink: the light themes put a near-white c2
 * under the label and ink on it disappeared (3.0's lesson, kept).
 */

import { Text, View, type TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { rgba } from '../lib/theme';
import { danger, dangerTint, fonts, gradientFill, palette, soft, touchMin } from '../theme/tokens';
import { BubblePressable } from './bubbles';
import { Icon, type IconName } from './Icon';
import { pressedStyle } from './motion';

/** What every button takes. */
interface ButtonBase {
  /** The visible words. Required: there is no icon-only button in this app. */
  label: string;
  onPress: () => void;
  /** A glyph BEFORE the label. Optional, and never instead of it. */
  icon?: IconName;
  /** Greyed and inert, and said so to a screen reader. */
  disabled?: boolean;
  /** The spoken name, when it should be fuller than the visible words. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

const LABEL_PRIMARY: TextStyle = { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 20 };
const LABEL: TextStyle = { fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 20 };

/** A disabled button keeps its shape and loses its voice. */
const DISABLED = { opacity: 0.4 } as const;

/**
 * THE commit: full width, 54 tall, the theme gradient, `onAcc` text.
 *
 * `variant` is 3.0's API, kept so the sheets not yet redone compile: `ghost`
 * draws a full-width `SecondaryButton`, `danger` the coral outline of the
 * danger confirm's destructive answer. New code does not pass it.
 */
export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  variant = 'primary',
}: ButtonBase & {
  /** @deprecated 3.0 — use `SecondaryButton` (`ghost`) or the danger confirm (`danger`). */
  variant?: 'primary' | 'ghost' | 'danger';
}) {
  if (variant === 'ghost') {
    return (
      <SecondaryButton
        label={label}
        onPress={onPress}
        icon={icon}
        disabled={disabled}
        fullWidth
        size="large"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
      />
    );
  }
  const isDanger = variant === 'danger';
  const textColor = isDanger ? danger : palette.onAcc;
  return (
    <BubblePressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      radius="pill"
      // On a filled pill the accent ring is invisible; the label's own colour is
      // the one that can be seen leaving.
      bubbleColor={textColor}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={(state) => [
        pressedStyle(state),
        {
          height: 54,
          alignSelf: 'stretch',
          borderRadius: 9999,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 20,
          gap: 8,
        },
        isDanger
          ? { backgroundColor: dangerTint.wash, borderColor: dangerTint.outline, borderWidth: 1 }
          : null,
        disabled ? DISABLED : null,
      ]}
    >
      {isDanger ? null : <GradientFill />}
      {icon ? <Icon name={icon} size={20} color={textColor} /> : null}
      <Text
        // A fixed 54 tall: a long label ("Add expense to Entertainment") clips
        // with an ellipsis rather than growing the pill into two lines.
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[LABEL_PRIMARY, { color: textColor, flexShrink: 1 }]}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * An outlined pill — every action that is not THE action.
 *
 *   tone     `neutral` (default): a faint ink outline, `inkSoft` text.
 *            `accent`: the outline and the text in the theme's `acc` — for the
 *            one secondary that moves things forward (`Set budget`).
 *   size     `regular` (default) 40 drawn / 44 touched; `large` 54, to sit
 *            beside or under a `PrimaryButton` at the same height.
 *   fullWidth  stretch to the parent instead of hugging the label.
 */
export function SecondaryButton({
  label,
  onPress,
  icon,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  tone = 'neutral',
  size = 'regular',
  fullWidth = false,
}: ButtonBase & {
  tone?: 'neutral' | 'accent';
  size?: 'regular' | 'large';
  fullWidth?: boolean;
}) {
  const accent = tone === 'accent';
  const color = accent ? palette.acc : palette.inkSoft;
  const height = size === 'large' ? 54 : 40;
  return (
    <BubblePressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      radius="pill"
      hitSlop={size === 'large' ? 0 : (touchMin - height) / 2}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={(state) => [
        pressedStyle(state),
        {
          height,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          borderRadius: 9999,
          borderWidth: 1,
          borderColor: accent ? rgba(palette.acc, 0.45) : soft.outline,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingLeft: icon ? 12 : 16,
          paddingRight: 16,
          gap: 6,
        },
        disabled ? DISABLED : null,
      ]}
    >
      {icon ? <Icon name={icon} size={18} color={color} /> : null}
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[LABEL, { color, flexShrink: 1 }, accent ? { fontFamily: fonts.uiSemibold } : null]}
      >
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * A bare label, 44 tall — the quiet way out of a sheet (`Cancel`), or a small
 * step forward (`Show 3 more`).
 *
 *   tone   `muted` (default) for leaving or skipping; `accent` (3.0's `green`
 *          still works) for the one that does something for you.
 *   align  `center` (default) or `start` — a sentence-like action at the left
 *          edge of a list.
 */
export function TextButton({
  label,
  onPress,
  icon,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  tone = 'muted',
  align = 'center',
}: ButtonBase & {
  tone?: 'muted' | 'accent' | 'green';
  align?: 'center' | 'start';
}) {
  const color = tone === 'muted' ? palette.inkMuted : palette.acc;
  return (
    <TextAction
      label={label}
      onPress={onPress}
      icon={icon}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      color={color}
      align={align}
    />
  );
}

/**
 * Coral words: `Reset settings`, `Delete this account`. The ONE door into a
 * destructive confirm (`ConfirmSheet tone="danger"`) — it opens the question, and
 * the question does the deleting. Left-aligned by default, because it sits at
 * the foot of a page like the last sentence of it rather than like a button
 * competing with the primary.
 *
 * Coral here and not muted (3.0's `DangerFootAction`): the redesign spends the
 * hue on the WORD so the user knows before tapping that this one costs
 * something; the confirm repeats it so there is still a last chance.
 */
export function DangerTextButton({
  label,
  onPress,
  icon,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  align = 'start',
}: ButtonBase & { align?: 'center' | 'start' }) {
  return (
    <TextAction
      label={label}
      onPress={onPress}
      icon={icon}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      color={danger}
      align={align}
    />
  );
}

function TextAction({
  label,
  onPress,
  icon,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  color,
  align,
}: Required<Pick<ButtonBase, 'label' | 'onPress'>> &
  Omit<ButtonBase, 'label' | 'onPress'> & { color: string; align: 'center' | 'start' }) {
  return (
    <BubblePressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      radius={14}
      bubbleColor={color}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={(state) => [
        pressedStyle(state),
        {
          minHeight: touchMin,
          alignSelf: align === 'start' ? 'flex-start' : 'center',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: align === 'start' ? 4 : 12,
          gap: 6,
        },
        disabled ? DISABLED : null,
      ]}
    >
      {icon ? (
        <View>
          <Icon name={icon} size={18} color={color} />
        </View>
      ) : null}
      <Text maxFontSizeMultiplier={1.3} style={[LABEL, { color }]}>
        {label}
      </Text>
    </BubblePressable>
  );
}

/**
 * The theme gradient as the background of a pill (or of any rounded box):
 * absolutely positioned, the FIRST child of whatever it fills, `radius` its
 * corner. Here rather than in `primitives.tsx` so that file can re-export the
 * buttons without the two importing each other.
 */
export function GradientFill({ radius = 9999 }: { radius?: number }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: radius,
        overflow: 'hidden',
      }}
    >
      <LinearGradient {...gradientFill()} style={{ flex: 1 }} />
    </View>
  );
}
