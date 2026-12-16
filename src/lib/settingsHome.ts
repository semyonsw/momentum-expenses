/**
 * The words on the Settings screen's rows (3.1) — what each row says about the
 * thing behind it, decided here so it can be tested without a renderer.
 *
 * The 3.1 Settings is a list of rows with a VALUE on the right (`Currency ·
 * AMD`, `Opens on · Day, expenses`) instead of 3.0's rows with a sentence under
 * each describing what the row was for. A value is the answer the user opened the
 * screen to check; a description is something read once and then skipped forever.
 * So every value is short — a word or two — and never a sentence.
 */

import { t } from './i18n';
import { INTERVAL_LABELS, type Direction, type Interval } from './money';

/** `Day, expenses` — where Finance starts, as the `Opens on` row's value. */
export function describeOpensOn(interval: Interval, direction: Direction): string {
  return `${t(INTERVAL_LABELS[interval])}, ${direction === 'income' ? t('incomes') : t('expenses')}`;
}

/**
 * The `AI coach` row's value: only whether it works. The model and the test time
 * are on the AI screen; here the question is "is it on", and "testing" counts as
 * not yet — a test that is running has not passed.
 */
export function describeAiStatus(status: 'off' | 'testing' | 'ready' | 'error'): {
  text: string;
  tone: 'accent' | 'coral' | 'muted';
} {
  if (status === 'ready') return { text: t('Connected'), tone: 'accent' };
  if (status === 'error') return { text: t('Key failed'), tone: 'coral' };
  return { text: t('Not set up'), tone: 'muted' };
}

/**
 * The automatic-backup row's caption: which of the two facts it needs is
 * missing, or — when it has both — where the copies go. `folder` is the already
 * readable folder name (`backupFile.folderLabel`), or null when none is granted.
 */
export function describeAutoBackup(enabled: boolean, folder: string | null): string {
  if (!enabled) return folder ? t('Off · folder: {folder}', undefined, { folder }) : t('Off');
  if (!folder) return t('Needs a folder');
  return t('After every change · {folder}', undefined, { folder });
}

/** A list in rows of `size`, for the 4 × 2 preset grid. The last row may be short. */
export function rowsOf<T>(list: readonly T[], size: number): T[][] {
  const width = Math.max(1, Math.floor(size));
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += width) out.push(list.slice(i, i + width));
  return out;
}
