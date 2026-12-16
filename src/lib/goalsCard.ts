/**
 * A savings goal's card (3.1): the date in its corner and the line at its foot.
 *
 *   [💻] New laptop                       By 31 March  ›
 *   ( 58% )  Saved 380,000 of 650,000 AMD · From Cash
 *   ──────────────────────────────────────────────────
 *   45,000 a month to get there                          ← accent
 *
 * The verdict is `goalProgress` (`goals.ts`); this only words it for the card.
 * The foot line ALWAYS says something, where 3.0's status line was absent for a
 * goal with no date: "Set a date to get a monthly amount" tells the user what
 * the missing figure would take, instead of leaving a gap that reads as a bug.
 *
 * The monthly figure drops the currency (`45,000 a month`): the card's `of
 * 650,000 AMD` names it two lines up. A past date, a paused goal: muted, in the
 * same words `describeGoalStatus` used, because they are facts, not targets.
 */

import { formatShortDay, formatLongDay } from './days';
import { describeGoalStatus, type GoalProgress, type SavingsGoal } from './goals';
import { t, type Language } from './i18n';
import { formatValue } from './money';

/**
 * `By 31 March`, with the year only when the date is a year or more away — a
 * date inside the next twelve months has one possible year. `No date` without.
 */
export function goalDateLabel(goal: SavingsGoal, today: string, lang: Language = 'en'): string {
  if (!goal.by) return t('No date', lang);
  const yearOn = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
  const date = goal.by < yearOn ? formatShortDay(goal.by, lang) : formatLongDay(goal.by, lang);
  return t('By {date}', lang, { date });
}

export interface GoalFootLine {
  text: string;
  tone: 'accent' | 'muted';
}

export function goalFootLine(
  progress: GoalProgress,
  accountName: string,
  currency: string,
  scale: number,
  lang: Language = 'en',
): GoalFootLine {
  if (progress.state === 'active') {
    return progress.perMonth === null
      ? { text: t('Set a date to get a monthly amount', lang), tone: 'muted' }
      : {
          text: t('{amount} a month to get there', lang, {
            amount: formatValue(progress.perMonth, scale),
          }),
          tone: 'accent',
        };
  }
  const text = describeGoalStatus(progress, accountName, currency, scale, lang) ?? '';
  return { text, tone: progress.state === 'reached' ? 'accent' : 'muted' };
}
