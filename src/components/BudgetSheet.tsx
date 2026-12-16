/**
 * BudgetSheet — one category's monthly budget (M1; 3.1 layout).
 *
 *   Food                                    ← or "Set a budget", with a picker
 *   Category   (🧊 Food) (🚌 Transport) …   ← only from the screen's button
 *   Monthly budget · AMD
 *   ( −5,000 )      80,000      ( +5,000 )
 *   Set it to 0 to remove the budget.
 *   Tell me at 80% and 100%       On (●━)
 *   [ Save budget ]
 *   Cancel
 *   ───────────
 *   Remove budget                           ← coral, only when one is set
 *
 * Zero is still "no budget", and `Remove budget` is that zero as a visible
 * word (3.1: no action hidden behind knowing a rule). It saves straight away
 * rather than asking first, unlike a delete: a budget is a plan, it holds no
 * record, and typing the figure back restores everything it was.
 *
 * THE PICKER is for `Set a budget` at the foot of the screen, which has no row
 * to start from. It lands on the first category without a budget; moving it
 * loads that category's own figure and switch, so the sheet never shows one
 * category's number under another's name.
 *
 * The alert switch is off until it is turned on here, per budget, and turning
 * it on is the moment the phone is asked for the permission (as a reminder's
 * switch does): it is the one moment the user knows why.
 */

import { useState } from 'react';
import { Text } from 'react-native';

import { FieldHint, FieldLabel, ChipRow, SheetFoot, SwitchField } from './PlanSheetFields';
import { PlanFigure } from './PlanFigure';
import { Sheet } from './Sheet';
import { Chip } from './ui';
import { useT } from '../hooks/useT';
import { ensureNotificationPermission } from '../lib/notify';
import type { ID } from '../types/models';
import { palette, typeScale } from '../theme/tokens';

/** One category the picker offers, with what it holds now. */
export interface BudgetChoice {
  id: ID;
  name: string;
  glyph: string;
  /** The current figure, 0 for none. */
  monthly: number;
  alerts: boolean;
}

export function BudgetSheet({
  title,
  start,
  choices,
  currency,
  scale,
  onSave,
  onDismiss,
}: {
  title: string;
  /** The category it opens on. */
  start: BudgetChoice;
  /** Present = a category picker above the figure (the screen's `Set a budget`). */
  choices?: readonly BudgetChoice[];
  currency: string;
  scale: number;
  onSave: (categoryId: ID, monthly: number, alerts: boolean) => void;
  onDismiss: () => void;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<BudgetChoice>(start);
  const [value, setValue] = useState(start.monthly);
  const [notify, setNotify] = useState(start.alerts);
  const [blocked, setBlocked] = useState(false);
  // The figure field keeps its own text: a new key re-seeds it when the
  // picker moves to a category with a different budget.
  const choose = (next: BudgetChoice) => {
    setChosen(next);
    setValue(next.monthly);
    setNotify(next.alerts);
  };

  return (
    <Sheet title={title} onDismiss={onDismiss}>
      {choices ? (
        <>
          <FieldLabel first>{t('Category')}</FieldLabel>
          <ChipRow>
            {choices.map((choice) => (
              <Chip
                key={choice.id}
                label={choice.name}
                glyph={choice.glyph}
                selected={choice.id === chosen.id}
                onPress={() => choose(choice)}
              />
            ))}
          </ChipRow>
        </>
      ) : null}

      <FieldLabel first={!choices}>{`${t('Monthly budget')} · ${currency}`}</FieldLabel>
      <PlanFigure
        key={chosen.id}
        value={value}
        onChange={setValue}
        scale={scale}
        currency={currency}
        accessibilityLabel={t('Budget in {currency}', { currency })}
      />
      <FieldHint>{t('Set it to 0 to remove the budget.')}</FieldHint>

      <SwitchField
        label={t('Tell me at 80% and 100%')}
        hint={t('One notification each, once a month.')}
        value={notify}
        onChange={(on) => {
          setNotify(on);
          if (on)
            void ensureNotificationPermission().then((state) => setBlocked(state !== 'granted'));
        }}
      />
      {notify && blocked ? (
        <Text maxFontSizeMultiplier={1.3} style={[typeScale.micro, { color: palette.inkMuted }]}>
          {t('Notifications are switched off for this app, so nothing will arrive.')}
        </Text>
      ) : null}

      <SheetFoot
        saveLabel={t('Save budget')}
        canSave
        onSave={() => onSave(chosen.id, value, notify)}
        onDismiss={onDismiss}
        danger={
          chosen.monthly > 0
            ? {
                label: t('Remove budget'),
                hint: t('Nothing recorded changes.'),
                onPress: () => onSave(chosen.id, 0, false),
              }
            : undefined
        }
      />
    </Sheet>
  );
}
