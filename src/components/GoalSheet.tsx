/**
 * GoalSheet — add or edit one savings goal (M5; 3.1 layout).
 *
 *   New laptop
 *   Icon    Name
 *   [ 💻 ]  [ New laptop                ]
 *   Target · AMD
 *   ( −5,000 )    650,000    ( +5,000 )
 *   Account
 *   (💵 Cash) (🏦 Savings)
 *   The goal fills as this account's balance grows.
 *   A date to reach it by               On (●━)
 *   By                     March 2027  (−) (+)
 *   [ Save ]
 *   Cancel
 *   ─────────────
 *   Delete this goal                    ← coral, opens the screen's confirm
 *
 * Every input has its name above it (3.1): 3.0 showed one `NAME` kicker over a
 * glyph field and a name field side by side, and the glyph field read as a
 * second, unlabelled box. Now each says what it is.
 *
 * The date steps by MONTHS and lands on the month's last day: "by March" is how
 * people set a savings date, and a day picker would ask for a precision nobody
 * has. Off means "someday" — the goal shows its progress and no monthly figure.
 *
 * Deleting follows the destructive rule (U19): the coral word here opens the
 * screen's danger confirm. It removes the goal and nothing else: the money is
 * in its account either way.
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
import { Chip } from './ui';
import { useLanguage, useT } from '../hooks/useT';
import { formatMonth, parseDay } from '../lib/days';
import { lastGlyph } from '../lib/glyph';
import { monthEndAhead, type GoalDraft } from '../lib/goals';
import type { MoneyAccount } from '../lib/money';

/** Whole months from `today`'s month to `by`'s. */
function monthOffset(today: string, by: string): number {
  const a = parseDay(today);
  const b = parseDay(by);
  if (!a || !b) return 0;
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
}

export function GoalSheet({
  title,
  initial,
  accounts,
  today,
  currency,
  scale,
  onSave,
  onDelete,
  onDismiss,
}: {
  title: string;
  initial: GoalDraft;
  /** Live accounts only. */
  accounts: readonly MoneyAccount[];
  today: string;
  currency: string;
  scale: number;
  onSave: (draft: GoalDraft) => void;
  onDelete?: () => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const lang = useLanguage();
  const [draft, setDraft] = useState<GoalDraft>(initial);
  const patch = (next: Partial<GoalDraft>) => setDraft((current) => ({ ...current, ...next }));
  const offset = draft.by ? monthOffset(today, draft.by) : 6;
  const byDate = draft.by ? parseDay(draft.by) : null;
  const ready = draft.name.trim() !== '' && draft.target > 0;

  return (
    <Sheet title={title} onDismiss={onDismiss}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ width: 64 }}>
          <FieldLabel first>{t('Icon')}</FieldLabel>
          <FieldWell
            value={draft.glyph}
            placeholder="🎯"
            // By grapheme, like every other glyph field: two CODE POINTS cut a
            // ZWJ emoji in half and kept two pictures when one replaced another.
            onChangeText={(text) => patch({ glyph: lastGlyph(text) })}
            accessibilityLabel={t('Icon')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <FieldLabel first>{t('Name')}</FieldLabel>
          <FieldWell
            value={draft.name}
            placeholder={t('e.g. New laptop')}
            onChangeText={(name) => patch({ name })}
            accessibilityLabel={t('Name')}
          />
        </View>
      </View>

      <FieldLabel>{`${t('Target')} · ${currency}`}</FieldLabel>
      <PlanFigure
        value={draft.target}
        onChange={(target) => patch({ target })}
        scale={scale}
        currency={currency}
        accessibilityLabel={t('Target in {currency}', { currency })}
      />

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
      <FieldHint>{t('The goal fills as this account’s balance grows.')}</FieldHint>

      <SwitchField
        label={t('A date to reach it by')}
        hint={t('Then it says what a month needs.')}
        value={draft.by !== null}
        onChange={(on) => patch({ by: on ? monthEndAhead(today, offset) : null })}
      />
      {draft.by && byDate ? (
        <StepField
          label={t('By')}
          value={formatMonth(byDate.getFullYear(), byDate.getMonth(), lang)}
          onDecrease={() => patch({ by: monthEndAhead(today, Math.max(0, offset - 1)) })}
          onIncrease={() => patch({ by: monthEndAhead(today, Math.min(240, offset + 1)) })}
        />
      ) : null}

      <SheetFoot
        saveLabel={t('Save')}
        canSave={ready}
        onSave={() => onSave(draft)}
        onDismiss={onDismiss}
        danger={
          onDelete
            ? {
                label: t('Delete this goal'),
                hint: t('The money stays where it is.'),
                onPress: onDelete,
              }
            : undefined
        }
      />
    </Sheet>
  );
}
