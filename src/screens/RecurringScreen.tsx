/**
 * RecurringScreen — what repeats, and what is due (M2; 3.1 layout).
 *
 *   ‹ Back
 *   Recurring
 *   246,900 AMD a month
 *   Plus 64,000 AMD a year
 *   ╭ Due today ─────────────────────────────────╮   ← lit card, only when due
 *   │ [🏠] Rent                         150,000  │
 *   │      Monthly on the 5th · Cash             │
 *   │ ( ✓ Confirm, it's paid )            Skip   │
 *   ╰────────────────────────────────────────────╯
 *   All payments
 *   [📱] Phone                           5,900  ›
 *        Monthly on the 12th · Online
 *   [          + Add a payment          ]            ← pinned at the foot
 *
 * The list is the PLANS. The due card is the same question Finance asks
 * (`dueList`, oldest first, live accounts only), here too because this is the
 * screen a user opens to deal with their payments — 3.0 showed "Due today" on
 * the row and made them go back to Finance to answer it. `Confirm` is the
 * louder answer (accent outline, not the gradient: the screen's one gradient is
 * `Add a payment`), `Skip` the quiet one. Neither asks first; both can be
 * undone — through the shell's toast when it passes `onToast`, otherwise by an
 * `Undo` on a line that stays where the card was until the next answer.
 *
 * A row opens the editor; deleting from there asks first, in a danger confirm,
 * and removes the plan only — every amount it recorded stays.
 *
 * The headline states each period as itself (`lib/recurringSummary.ts`) rather
 * than converting weekly payments into a monthly figure.
 */

import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton, SecondaryButton, TextButton } from '../components/buttons';
import { ConfirmSheet } from '../components/ConfirmSheet';
import type { ToastAction } from '../components/glass';
import { RecurringSheet, newRecurringDraft } from '../components/RecurringSheet';
import { ScreenHeader } from '../components/ScreenHeader';
import { Card, IconTile, ListRow, SectionHeading } from '../components/ui';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useToday } from '../hooks/useToday';
import { useLanguage, useT } from '../hooks/useT';
import { formatShortDay } from '../lib/days';
import { formatMoney, formatValue } from '../lib/money';
import {
  countsFor,
  describeSchedule,
  dueList,
  dueWord,
  nextOccurrence,
  nextWord,
  skipLabel,
  type DueOccurrence,
  type RecurringDraft,
  type RecurringPayment,
} from '../lib/recurring';
import { recurringHeadline, recurringSums } from '../lib/recurringSummary';
import { useMoney } from '../state/moneyStore';
import { useSettings } from '../state/settingsStore';
import { fonts, gutter, palette, typeScale } from '../theme/tokens';

export function RecurringScreen({
  onBack,
  onToast,
}: {
  onBack: () => void;
  /** The shell's toast. Without it, an answered payment's Undo stays on the screen. */
  onToast?: (text: string, action?: ToastAction) => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();
  const recurring = useMoney((s) => s.recurring);
  const categories = useMoney((s) => s.categories);
  const accounts = useMoney((s) => s.accounts);
  const addRecurring = useMoney((s) => s.addRecurring);
  const updateRecurring = useMoney((s) => s.updateRecurring);
  const deleteRecurring = useMoney((s) => s.deleteRecurring);
  const confirmRecurring = useMoney((s) => s.confirmRecurring);
  const skipRecurring = useMoney((s) => s.skipRecurring);
  const undoRecurring = useMoney((s) => s.undoRecurring);
  const pinScale = useMoney((s) => s.pinScale);

  /** `null` closed, `'new'` adding, or the payment being edited. */
  const [editing, setEditing] = useState<RecurringPayment | 'new' | null>(null);
  const [deleting, setDeleting] = useState<RecurringPayment | null>(null);
  /** The last answer given here, while it can still be undone in place. */
  const [answered, setAnswered] = useState<{ id: string; date: string; text: string } | null>(null);

  const items = useMemo(() => recurring ?? [], [recurring]);
  const live = useMemo(() => accounts.filter((account) => account.archivedAt === null), [accounts]);
  const due = useMemo(
    () =>
      dueList(
        items.filter((item) => live.some((row) => row.id === item.accountId)),
        today,
      ),
    [items, live, today],
  );
  const headline = recurringHeadline(recurringSums(items), currency, scale, lang);
  const nameOf = (item: RecurringPayment) =>
    item.name || categories.find((category) => category.id === item.categoryId)?.name || '';
  const glyphOf = (item: RecurringPayment) =>
    categories.find((category) => category.id === item.categoryId)?.glyph ?? '•';
  const accountOf = (item: RecurringPayment) =>
    accounts.find((row) => row.id === item.accountId)?.name ?? '';
  const scheduleLine = (item: RecurringPayment) => {
    const account = accountOf(item);
    return `${describeSchedule(item.schedule, lang)}${account ? ` · ${account}` : ''}`;
  };

  const save = (draft: RecurringDraft) => {
    // A plan's figure is money written down: it pins the scale like an amount.
    pinScale(scale);
    if (editing === 'new') addRecurring(draft, today);
    else if (editing) updateRecurring(editing.id, draft);
    setEditing(null);
  };

  const tell = (item: RecurringPayment, date: string, text: string) => {
    const undo = () => {
      undoRecurring(item.id, date);
      setAnswered(null);
    };
    if (onToast) onToast(text, { label: t('Undo'), onPress: undo });
    else setAnswered({ id: item.id, date, text });
  };
  const confirmDue = ({ item, date }: DueOccurrence) => {
    // An amount is about to be written: pin the scale it is in (U25).
    pinScale(scale);
    if (!confirmRecurring(item.id, date)) return;
    const when = countsFor(item, date, lang) ?? formatShortDay(date, lang);
    tell(
      item,
      date,
      t('{name} · {amount} recorded · {when}', {
        name: nameOf(item),
        amount: formatMoney(item.value, currency, scale),
        when,
      }),
    );
  };
  const skipDue = ({ item, date }: DueOccurrence) => {
    skipRecurring(item.id, date);
    tell(item, date, t('{name} skipped. Nothing was recorded.', { name: nameOf(item) }));
  };

  const first = due[0];

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader title={t('Recurring')} onBack={onBack}>
        {headline.lead ? (
          <View style={{ marginTop: 8, gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <Text
                maxFontSizeMultiplier={1.2}
                style={{
                  fontFamily: fonts.numBold,
                  fontSize: 28,
                  lineHeight: 34,
                  letterSpacing: -0.8,
                  color: palette.ink,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {headline.lead.figure}
              </Text>
              <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, muted]}>
                {headline.lead.unit}
              </Text>
            </View>
            {headline.rest.map((line) => (
              <Text key={line} maxFontSizeMultiplier={1.3} style={[typeScale.body, muted]}>
                {line}
              </Text>
            ))}
          </View>
        ) : (
          <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, muted, { marginTop: 8 }]}>
            {t('Rent, a phone plan, a gym: add one and it asks on its day.')}
          </Text>
        )}
      </ScreenHeader>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: 24, gap: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {answered ? (
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            accessibilityLiveRegion="polite"
          >
            <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted, { flex: 1 }]}>
              {answered.text}
            </Text>
            <TextButton
              label={t('Undo')}
              tone="accent"
              onPress={() => {
                undoRecurring(answered.id, answered.date);
                setAnswered(null);
              }}
            />
          </View>
        ) : null}

        {first ? (
          <Card tone="accent">
            <View accessibilityRole="summary" style={{ gap: 12 }}>
              <Text
                maxFontSizeMultiplier={1.3}
                style={[typeScale.label, { fontFamily: fonts.uiSemibold, color: palette.acc }]}
              >
                {dueWord(first.date, today, lang)}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <IconTile glyph={glyphOf(first.item)} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.3}
                    style={[typeScale.body, { fontFamily: fonts.uiSemibold, color: palette.ink }]}
                  >
                    {nameOf(first.item)}
                  </Text>
                  <Text maxFontSizeMultiplier={1.3} style={[typeScale.label, muted]}>
                    {[scheduleLine(first.item), countsFor(first.item, first.date, lang)]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={{
                    fontFamily: fonts.numBold,
                    fontSize: 18,
                    lineHeight: 24,
                    color: palette.ink,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatValue(first.item.value, scale)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton
                    label={t('Confirm, it’s paid')}
                    icon="check"
                    tone="accent"
                    fullWidth
                    accessibilityLabel={t('Confirm {name} is paid', { name: nameOf(first.item) })}
                    onPress={() => confirmDue(first)}
                  />
                </View>
                <TextButton
                  label={t('Skip')}
                  accessibilityLabel={skipLabel(first.item.schedule, lang)}
                  onPress={() => skipDue(first)}
                />
              </View>
              {due.length > 1 ? (
                <Text maxFontSizeMultiplier={1.3} style={[typeScale.micro, muted]}>
                  {t('{n} more due after this one', { n: due.length - 1 })}
                </Text>
              ) : null}
            </View>
          </Card>
        ) : null}

        {items.length > 0 ? (
          <View>
            <SectionHeading title={t('All payments')} />
            {items.map((item, index) => {
              const when = nextWord(nextOccurrence(item, today), today, lang);
              return (
                <ListRow
                  key={item.id}
                  title={nameOf(item)}
                  glyph={glyphOf(item)}
                  subtitle={scheduleLine(item)}
                  value={formatValue(item.value, scale)}
                  divider={index < items.length - 1}
                  onPress={() => setEditing(item)}
                  accessibilityLabel={`${nameOf(item)}, ${formatMoney(item.value, currency, scale)}, ${scheduleLine(item)}${when ? `, ${when}` : ''}`}
                  accessibilityHint={t('Opens the payment')}
                />
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{ paddingHorizontal: gutter, paddingTop: 12, paddingBottom: insets.bottom + 16 }}
      >
        <PrimaryButton label={t('Add a payment')} icon="plus" onPress={() => setEditing('new')} />
      </View>

      {editing ? (
        <RecurringSheet
          title={editing === 'new' ? t('New payment') : nameOf(editing)}
          initial={
            editing === 'new'
              ? newRecurringDraft(categories, live[0]?.id ?? accounts[0].id, today)
              : {
                  name: editing.name,
                  categoryId: editing.categoryId,
                  accountId: editing.accountId,
                  value: editing.value,
                  schedule: editing.schedule,
                  wholeMonth: editing.wholeMonth === true,
                }
          }
          categories={categories}
          accounts={live}
          today={today}
          currency={currency}
          scale={scale}
          onSave={save}
          onDelete={
            editing === 'new'
              ? undefined
              : () => {
                  const held = editing;
                  setEditing(null);
                  setDeleting(held);
                }
          }
          onDismiss={() => setEditing(null)}
        />
      ) : null}

      {deleting ? (
        <ConfirmSheet
          tone="danger"
          title={t('Delete “{name}”?', { name: nameOf(deleting) })}
          body={t('It stops being asked about. Everything it already recorded stays recorded.')}
          confirmLabel={t('Delete it')}
          cancelLabel={t('Keep it')}
          onConfirm={() => {
            const held = deleting;
            setDeleting(null);
            deleteRecurring(held.id);
          }}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </View>
  );
}

const muted = { color: palette.inkMuted } as const;
