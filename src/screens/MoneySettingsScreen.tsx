/**
 * MoneySettingsScreen — what Finance counts in, and what it opens on (3.1).
 *
 *   ┌──────────────────────────────────────────────┐
 *   │ ‹ Back                                       │
 *   │ Finance settings                             │
 *   │ Currency                                     │
 *   │ ┌ Currency label ──────────────────────────┐ │
 *   │ │ [ AMD                                  ] │ │
 *   │ │ A label only. Nothing is converted.      │ │
 *   │ └──────────────────────────────────────────┘ │
 *   │ Finance opens on                             │
 *   │ ┌ Period   (Day)(Week)(Month)(Year)(All)   ┐ │
 *   │ │ Direction  [ Expenses | Incomes ]        │ │
 *   │ └──────────────────────────────────────────┘ │
 *   │ History opens on                             │
 *   │ ┌ Range  (Week)(Month)(3 months)(Year)(All)┐ │
 *   └──────────────────────────────────────────────┘
 *
 * ── THE CURRENCY IS A LABEL, AND THE SCREEN SAYS SO ────────────────────────
 *
 * Nothing is converted. Every amount is a plain integer with no currency on it,
 * and changing this field repaints every figure in the app without touching a
 * single one of them. Converting would need a rate, a date for that rate, and an
 * opinion about what last March's taxi cost in the new unit; the app has none of
 * those, and inventing them would rewrite somebody's history to make a label
 * change look tidy. 3.0 said so in a paragraph; 3.1 says it in one line under
 * the field, because the line is the whole contract and a paragraph is skipped.
 *
 * ── CHIPS FOR FIVE, SEGMENTED FOR TWO ──────────────────────────────────────
 *
 * Direction is two options and a `Segmented` track. The two five-option choices
 * are single-select `Chip`s that wrap instead: five segments on a 360 dp phone
 * leave 54 dp each, and `3 months` and `All time` clipped to an ellipsis. A
 * chip's selected state is the same filled light pill, so it reads the same.
 *
 * ── AND THE DEFAULTS ARE DEFAULTS, NOT LOCKS ───────────────────────────────
 *
 * The window stepper and the direction switch on Finance still do exactly what
 * they did. These say where the section STARTS — the tap you were paying every
 * single time.
 */

import { useState } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { KeyboardAwareScrollView } from '../components/KeyboardAware';
import { ScreenHeader } from '../components/ScreenHeader';
import { Caption, FieldLabel, SettingsTextField } from '../components/SettingsFields';
import { Card, Chip, SectionHeading, Segmented } from '../components/ui';
import { useT } from '../hooks/useT';
import { tap } from '../lib/feedback';
import { INTERVALS, INTERVAL_LABELS, type Direction } from '../lib/money';
import { centsNote } from '../lib/moneyUnits';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { TREND_RANGES, TREND_RANGE_LABELS } from '../lib/trends';
import { useSettings } from '../state/settingsStore';
import { gutter } from '../theme/tokens';

export function MoneySettingsScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  const settings = useSettings();

  /*
   * The field is uncontrolled-ish on purpose: the store sanitizes (uppercases,
   * trims, caps at four) and a controlled field fed straight from that fights the
   * keyboard — you could not type a lowercase letter, and clearing the field to
   * retype would snap it back to `AMD` under the cursor. So the draft is local
   * while the field has focus, and the store hears about it on blur.
   */
  const [draft, setDraft] = useState(settings.currencyCode);
  const cents = centsNote(useMoneyScale(), settings.currencyCode);

  const directions: { value: Direction; label: string }[] = [
    { value: 'expense', label: t('Expenses') },
    { value: 'income', label: t('Incomes') },
  ];

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('Finance settings')}
        /* Commits on the way out as well as on blur: Back with the keyboard up
           unmounts the field before its blur runs, and `USD` was lost. */
        onBack={() => {
          if (draft !== settings.currencyCode) settings.setCurrencyCode(draft);
          onBack();
        }}
      />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 8, paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <SectionHeading title={t('Currency')} />
        <Card>
          <FieldLabel>{t('Currency label')}</FieldLabel>
          <SettingsTextField
            label={t('Currency label')}
            value={draft}
            placeholder="AMD"
            onChangeText={setDraft}
            selectTextOnFocus
            autoCapitalize="characters"
            autoCorrect={false}
            onBlur={() => {
              settings.setCurrencyCode(draft);
              // Back from the sanitizer, so the field shows what was actually
              // stored rather than what was typed at it.
              setDraft(useSettings.getState().currencyCode);
            }}
          />
          <Caption>
            {/* Why the keypad has a `.` — or why, with this label, it does not (U25). */}
            {cents === 'cents'
              ? t('A label only, nothing is converted. Amounts are kept in cents.')
              : cents === 'wholeLog'
                ? t('A label only, nothing is converted. This log keeps whole units.')
                : t('A label only, nothing is converted. Up to four characters.')}
          </Caption>
        </Card>

        <SectionHeading title={t('Finance opens on')} style={{ marginTop: 24 }} />
        <Card>
          <FieldLabel>{t('Period')}</FieldLabel>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('Period')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
          >
            {INTERVALS.map((interval) => (
              <Chip
                key={interval}
                label={t(INTERVAL_LABELS[interval])}
                selected={interval === settings.moneyDefaultInterval}
                onPress={() => {
                  tap();
                  settings.setMoneyDefaultInterval(interval);
                }}
              />
            ))}
          </View>
          <View style={{ height: 16 }} />
          <FieldLabel>{t('Direction')}</FieldLabel>
          <Segmented
            options={directions}
            value={settings.moneyDefaultDirection}
            accessibilityLabel={t('Direction')}
            onChange={(value) => {
              tap();
              settings.setMoneyDefaultDirection(value);
            }}
          />
        </Card>

        <SectionHeading title={t('History opens on')} style={{ marginTop: 24 }} />
        <Card>
          <FieldLabel>{t('Range')}</FieldLabel>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('Range')}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
          >
            {TREND_RANGES.map((range) => (
              <Chip
                key={range}
                label={t(TREND_RANGE_LABELS[range])}
                selected={range === settings.moneyTrendRange}
                onPress={() => {
                  tap();
                  settings.setMoneyTrendRange(range);
                }}
              />
            ))}
          </View>
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}
