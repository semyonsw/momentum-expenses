/**
 * The form parts the three PLAN sheets share (3.1) — Budget, Savings goal,
 * Recurring payment: a field's visible label, a switch that says On or Off, a
 * − / + stepper, a wrapping row of chips, and the sheet's foot.
 *
 *   Monthly budget · AMD                         ← FieldLabel, above every input
 *   ( −5,000 )      80,000      ( +5,000 )
 *   Tell me at 80% and 100%            On (●━)   ← SwitchField
 *   On day                        5   (−) (+)    ← StepField
 *   [ Save budget ]                              ← SheetFoot: Save, Cancel,
 *   ─────────────────                               and the danger word under
 *   Remove budget                                   a hairline, away from Save
 *
 * Here and not in `primitives.tsx` because `SwitchRow` / `StepperRow` there are
 * 3.0's, drawn in Roboto with a hint paragraph, and still used by screens not
 * yet redone; changing them would restyle those screens from under them. These
 * are the 3.1 versions for these three sheets: Inter / Manrope, one-line hints.
 *
 * WHY A SWITCH SAYS "On" / "Off" IN WORDS: the track's only difference between
 * the two states is a theme gradient, and on the paler themes (Aurora, Aqua)
 * off and on were told apart by the knob's side alone. The word is the state.
 */

import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { DangerTextButton, PrimaryButton } from './buttons';
import { BubblePressable } from './bubbles';
import { pressedStyle } from './motion';
import { Toggle } from './primitives';
import { SheetCancel } from './Sheet';
import { useT } from '../hooks/useT';
import { fonts, palette, soft, touchMin, typeScale } from '../theme/tokens';

/** The visible name of the input under it. `first` drops the top gap. */
export function FieldLabel({ children, first = false }: { children: string; first?: boolean }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={[
        typeScale.label,
        { color: palette.inkMuted, marginTop: first ? 0 : 20, marginBottom: 8 },
      ]}
    >
      {children}
    </Text>
  );
}

/** One short muted line under a field. */
export function FieldHint({ children }: { children: string }) {
  return (
    <Text
      maxFontSizeMultiplier={1.3}
      style={[typeScale.micro, { color: palette.inkMuted, marginTop: 6 }]}
    >
      {children}
    </Text>
  );
}

/** Chips that wrap, 8 apart — an account, a category, a weekday. */
export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

/** A labelled switch with its state in words beside it. */
export function SwitchField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const t = useT();
  return (
    <View
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={[typeScale.body, { fontFamily: fonts.uiMedium, color: palette.ink }]}
        >
          {label}
        </Text>
        {hint ? (
          <Text
            maxFontSizeMultiplier={1.3}
            style={[typeScale.micro, { color: palette.inkMuted, marginTop: 2 }]}
          >
            {hint}
          </Text>
        ) : null}
      </View>
      <Text
        maxFontSizeMultiplier={1.3}
        importantForAccessibility="no"
        accessibilityElementsHidden
        style={[typeScale.label, { color: value ? palette.acc : palette.inkMuted }]}
      >
        {value ? t('On') : t('Off')}
      </Text>
      <Toggle value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** A value with a − and a + — the day of a month, the month of a date. */
export function StepField({
  label,
  hint,
  value,
  onDecrease,
  onIncrease,
}: {
  label: string;
  hint?: string;
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const t = useT();
  return (
    <View
      style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          maxFontSizeMultiplier={1.3}
          style={[typeScale.body, { fontFamily: fonts.uiMedium, color: palette.ink }]}
        >
          {label}
        </Text>
        {hint ? (
          <Text
            maxFontSizeMultiplier={1.3}
            style={[typeScale.micro, { color: palette.inkMuted, marginTop: 2 }]}
          >
            {hint}
          </Text>
        ) : null}
      </View>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{
          fontFamily: fonts.num,
          fontSize: 16,
          lineHeight: 20,
          color: palette.ink,
          fontVariant: ['tabular-nums'],
          marginRight: 4,
        }}
      >
        {value}
      </Text>
      <StepButton
        sign="−"
        accessibilityLabel={t('Decrease {label}', { label })}
        onPress={onDecrease}
      />
      <StepButton
        sign="+"
        accessibilityLabel={t('Increase {label}', { label })}
        onPress={onIncrease}
      />
    </View>
  );
}

/** A 44 dp circle with the sign as its text — the sign is the label. */
function StepButton({
  sign,
  accessibilityLabel,
  onPress,
}: {
  sign: '−' | '+';
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <BubblePressable
      onPress={onPress}
      radius="pill"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state) => [
        pressedStyle(state),
        {
          width: touchMin,
          height: touchMin,
          borderRadius: 9999,
          borderWidth: 1,
          borderColor: soft.outline,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: fonts.uiMedium, fontSize: 20, lineHeight: 24, color: palette.inkSoft }}
      >
        {sign}
      </Text>
    </BubblePressable>
  );
}

/**
 * Save (the sheet's one gradient), Cancel under it, and — when there is
 * something to remove — the coral word below a hairline, a clear gap away from
 * Save so a thumb aiming at one cannot land on the other.
 */
export function SheetFoot({
  saveLabel,
  canSave,
  onSave,
  onDismiss,
  danger,
}: {
  saveLabel: string;
  canSave: boolean;
  onSave: () => void;
  onDismiss: () => void;
  danger?: { label: string; hint?: string; onPress: () => void };
}) {
  const t = useT();
  return (
    <>
      <View style={{ marginTop: 24 }}>
        <PrimaryButton
          label={saveLabel}
          disabled={!canSave}
          onPress={() => {
            if (canSave) onSave();
          }}
        />
        <SheetCancel label={t('Cancel')} onDismiss={onDismiss} />
      </View>
      {danger ? (
        <View
          style={{
            marginTop: 16,
            paddingTop: 8,
            borderTopWidth: 1,
            borderTopColor: palette.hairline,
          }}
        >
          <DangerTextButton
            label={danger.label}
            accessibilityHint={danger.hint}
            onPress={danger.onPress}
          />
        </View>
      ) : null}
    </>
  );
}
