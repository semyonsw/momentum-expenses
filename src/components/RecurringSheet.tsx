/**
 * RecurringSheet — add or edit one recurring payment (M2; 3.1 layout).
 *
 *   Rent
 *   Name            [ Rent                         ]
 *   Amount · AMD    ( −5,000 )    150,000    ( +5,000 )
 *   Category        (🏠 Home) (🧊 Food) …
 *   Account         (💵 Cash) (💳 Online)
 *   Repeat          [ Weekly | Monthly | Yearly ]
 *   On day                                5   (−) (+)
 *   Counts for the whole month               Off (○━)
 *   On its day, Finance asks if it was paid.
 *   [ Save ]
 *   Cancel
 *   ─────────────
 *   Delete this payment                  ← coral, opens the screen's confirm
 *
 * Every input has its name above it (3.1), and the switch says On or Off.
 *
 * EXPENSE categories only: what repeats and gets forgotten is money going out.
 * The store and the lib take a recurring income as readily (a payment takes
 * its category's side), so offering one later is a chip row, not a migration.
 *
 * Deleting is the destructive rule's (U19): the coral word here, and the
 * screen behind asks in a danger confirm. It removes the PLAN only — whatever
 * it already recorded stays in the log.
 */

import { useState } from 'react';
import { View } from 'react-native';

import {
  ChipRow,
  FieldHint,
  FieldLabel,
  SheetFoot,
  StepField,
  SwitchField,
} from './PlanSheetFields';
import { PlanFigure } from './PlanFigure';
import { Sheet } from './Sheet';
import { FieldWell } from './primitives';
import { Chip, Segmented } from './ui';
import { useLanguage, useT } from '../hooks/useT';
import { monthNames, weekdayLabels } from '../lib/days';
import { categoriesFor, type MoneyAccount, type MoneyCategory } from '../lib/money';
import {
  daysIn,
  scheduleOfKind,
  type RecurringDraft,
  type RecurringSchedule,
  type ScheduleKind,
} from '../lib/recurring';
import type { ID } from '../types/models';

/** One step on a wrapping stepper: 31 → 1, 1 → 31. */
function wrap(value: number, step: 1 | -1, max: number): number {
  const next = value + step;
  return next < 1 ? max : next > max ? 1 : next;
}

export function RecurringSheet({
  title,
  initial,
  categories,
  accounts,
  today,
  currency,
  scale,
  onSave,
  onDelete,
  onDismiss,
}: {
  title: string;
  /** The payment being edited, or a starting draft for a new one. */
  initial: RecurringDraft;
  categories: readonly MoneyCategory[];
  /** Live accounts only. */
  accounts: readonly MoneyAccount[];
  today: string;
  currency: string;
  scale: number;
  onSave: (draft: RecurringDraft) => void;
  /** Present when editing: the coral word that asks to delete it. */
  onDelete?: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const [draft, setDraft] = useState<RecurringDraft>(initial);
  const patch = (next: Partial<RecurringDraft>) => setDraft((current) => ({ ...current, ...next }));
  const setSchedule = (schedule: RecurringSchedule) => patch({ schedule });
  const { schedule } = draft;
  const pickable = categoriesFor(categories, 'expense', { pickable: true });
  const ready = draft.value > 0 && draft.categoryId !== '';

  const kinds: { value: ScheduleKind; label: string }[] = [
    { value: 'weekly', label: t('Weekly') },
    { value: 'monthly', label: t('Monthly') },
    { value: 'yearly', label: t('Yearly') },
  ];

  return (
    <Sheet title={title} onDismiss={onDismiss}>
      <FieldLabel first>{t('Name')}</FieldLabel>
      <FieldWell
        value={draft.name}
        placeholder={t('e.g. Rent')}
        onChangeText={(name) => patch({ name })}
        accessibilityLabel={t('Name')}
      />

      <FieldLabel>{`${t('Amount')} · ${currency}`}</FieldLabel>
      <PlanFigure
        value={draft.value}
        onChange={(value) => patch({ value })}
        scale={scale}
        currency={currency}
        accessibilityLabel={t('Amount in {currency}', { currency })}
      />

      <FieldLabel>{t('Category')}</FieldLabel>
      <ChipRow>
        {pickable.map((category) => (
          <Chip
            key={category.id}
            label={category.name}
            glyph={category.glyph}
            selected={category.id === draft.categoryId}
            onPress={() => patch({ categoryId: category.id })}
          />
        ))}
      </ChipRow>

      <FieldLabel>{t('Account')}</FieldLabel>
      <ChipRow>
        {accounts.map((account) => (
          <Chip
            key={account.id}
            label={account.name}
            glyph={account.glyph}
            selected={account.id === draft.accountId}
            onPress={() => patch({ accountId: account.id })}
          />
        ))}
      </ChipRow>

      <FieldLabel>{t('Repeat')}</FieldLabel>
      <Segmented
        options={kinds}
        value={schedule.kind}
        onChange={(kind) => {
          if (kind !== schedule.kind) setSchedule(scheduleOfKind(kind, today));
        }}
        accessibilityLabel={t('Repeat')}
      />

      {schedule.kind === 'monthly' ? (
        <StepField
          label={t('On day')}
          hint={schedule.day > 28 ? t('In a shorter month, on its last day.') : undefined}
          value={String(schedule.day)}
          onDecrease={() => setSchedule({ ...schedule, day: wrap(schedule.day, -1, 31) })}
          onIncrease={() => setSchedule({ ...schedule, day: wrap(schedule.day, 1, 31) })}
        />
      ) : null}
      {schedule.kind === 'weekly' ? (
        <>
          <FieldLabel>{t('On')}</FieldLabel>
          <ChipRow>
            {weekdayLabels(lang).map((label, weekday) => (
              <Chip
                key={label}
                label={label}
                selected={weekday === schedule.weekday}
                onPress={() => setSchedule({ kind: 'weekly', weekday })}
              />
            ))}
          </ChipRow>
        </>
      ) : null}
      {schedule.kind === 'yearly' ? (
        <View>
          <StepField
            label={t('Month')}
            value={monthNames(lang)[schedule.month]}
            onDecrease={() => {
              const month = (schedule.month + 11) % 12;
              setSchedule({ ...schedule, month, day: Math.min(schedule.day, daysIn(2028, month)) });
            }}
            onIncrease={() => {
              const month = (schedule.month + 1) % 12;
              setSchedule({ ...schedule, month, day: Math.min(schedule.day, daysIn(2028, month)) });
            }}
          />
          <StepField
            label={t('On day')}
            value={String(schedule.day)}
            onDecrease={() =>
              setSchedule({
                ...schedule,
                day: wrap(schedule.day, -1, daysIn(2028, schedule.month)),
              })
            }
            onIncrease={() =>
              setSchedule({ ...schedule, day: wrap(schedule.day, 1, daysIn(2028, schedule.month)) })
            }
          />
        </View>
      ) : null}
      {schedule.kind === 'monthly' ? (
        <SwitchField
          label={t('Counts for the whole month')}
          hint={t('On no single day, the way rent is.')}
          value={draft.wholeMonth}
          onChange={(wholeMonth) => patch({ wholeMonth })}
        />
      ) : null}

      <FieldHint>{t('On its day, Finance asks if it was paid.')}</FieldHint>

      <SheetFoot
        saveLabel={t('Save')}
        canSave={ready}
        onSave={() => onSave(draft)}
        onDismiss={onDismiss}
        danger={
          onDelete
            ? {
                label: t('Delete this payment'),
                hint: t('What it already recorded stays recorded.'),
                onPress: onDelete,
              }
            : undefined
        }
      />
    </Sheet>
  );
}

/** A fresh draft: the first pickable expense category, the given subsection, monthly today. */
export function newRecurringDraft(
  categories: readonly MoneyCategory[],
  accountId: ID,
  today: string,
): RecurringDraft {
  const first = categoriesFor(categories, 'expense', { pickable: true })[0];
  return {
    name: '',
    categoryId: first?.id ?? '',
    accountId,
    value: 0,
    schedule: scheduleOfKind('monthly', today),
    wholeMonth: false,
  };
}
