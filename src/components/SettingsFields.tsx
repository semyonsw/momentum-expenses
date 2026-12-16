/**
 * SettingsFields — the three small pieces the settings screens build forms from
 * (3.1): a field's visible label, a text field under it, and the one short
 * caption a group may carry.
 *
 *   Currency label                 ← FieldLabel, 13 px medium, ink-muted
 *   ┌──────────────────────────┐
 *   │ AMD                      │   ← SettingsTextField, soft fill, corner 14
 *   └──────────────────────────┘
 *   A label only. Nothing is converted.   ← Caption, 13 px, ink-muted
 *
 * ── WHY NOT `FieldWell` ───────────────────────────────────────────────────
 *
 * `primitives.FieldWell` is 3.0's field: its label was a placeholder and its
 * box the old `surface-alt` well, drawn in Roboto. The redesign's rule is that
 * every input has a label you can still read once something is typed in it, so
 * the label is a separate line above the box, and the box is the same soft fill
 * as a `Card`. Shared by `MoneySettingsScreen` and `AiSettingsScreen` only — a
 * shared `ui.tsx` field is a foundation change, and this is the narrow version
 * of one until the foundation takes it.
 */

import type { ReactNode } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { useRevealOnFocus } from './KeyboardAware';
import { danger, fonts, palette, radius, soft, tint } from '../theme/tokens';

/** The visible name of a field or a control group, above it. */
export function FieldLabel({ children, nativeID }: { children: string; nativeID?: string }) {
  return (
    <Text
      nativeID={nativeID}
      maxFontSizeMultiplier={1.3}
      style={{
        fontFamily: fonts.uiMedium,
        fontSize: 13,
        lineHeight: 18,
        color: palette.inkMuted,
        marginBottom: 6,
      }}
    >
      {children}
    </Text>
  );
}

/** One short line under a group. One per group at most — see the house rule. */
export function Caption({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'coral' | 'accent';
}) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={{
        fontFamily: fonts.ui,
        fontSize: 13,
        lineHeight: 18,
        marginTop: 6,
        color: tone === 'coral' ? danger : tone === 'accent' ? palette.acc : palette.inkMuted,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * A single-line text field, 52 tall: soft fill, a 1 dp edge that turns the
 * accent while something is typed and coral on an error. `trailing` sits inside
 * the box at the right (a short hint, a swatch).
 */
export function SettingsTextField({
  label,
  invalid = false,
  monospace = false,
  trailing,
  ...input
}: Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  /** Spoken; the visible label is the `FieldLabel` above. */
  label: string;
  invalid?: boolean;
  monospace?: boolean;
  trailing?: ReactNode;
}) {
  const reveal = useRevealOnFocus();
  const filled = typeof input.value === 'string' && input.value !== '';
  return (
    <View
      style={{
        height: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderRadius: radius.inner,
        borderWidth: 1,
        borderColor: invalid ? 'rgba(240,138,120,0.6)' : filled ? tint(0.4) : soft.outline,
        backgroundColor: soft.fill,
      }}
    >
      <TextInput
        placeholderTextColor={palette.inkFaint}
        {...input}
        onFocus={(event) => {
          reveal();
          input.onFocus?.(event);
        }}
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.3}
        style={{
          flex: 1,
          minWidth: 0,
          padding: 0,
          fontFamily: monospace ? 'monospace' : fonts.ui,
          fontSize: monospace ? 14 : 16,
          color: palette.ink,
        }}
      />
      {trailing}
    </View>
  );
}
