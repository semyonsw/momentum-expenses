/**
 * The two directions a backup moves, and the only place every store is read and
 * written together.
 *
 *   stores ──currentSnapshot──► payload ──serializeBackup──► the file
 *   the file ──parseBackup──► envelope ──applyBackup──► stores
 *
 * It lives in `state/` rather than in `lib/` because it touches every store, and
 * outside React on purpose: an export is triggered by a button and a restore
 * replaces the state the buttons are rendered from, so neither belongs to a
 * component's lifecycle. `lib/backup.ts` stays pure and knows nothing about zustand.
 *
 * ── ONE WAY OUT AND ONE WAY IN ─────────────────────────────────────────────
 *
 * An export carries the settings, the money log and the assistant's chats; a
 * restore REPLACES the money and the settings with what the file says, and the
 * chats when the file carries any. That is what a restore is, and it is the only
 * one there is.
 *
 * There used to be more: a merge that added only the rows this phone did not
 * have, and a per-section export and import for each of Momentum's logs. Rows of
 * export and import are worse than two, because the one that matters (the whole
 * phone, out to a file you can read) stops being obvious among them. One file
 * holds everything; putting it back puts everything back.
 */

import {
  countPayload,
  serializeBackup,
  type BackupCounts,
  type BackupPayload,
} from '../lib/backup';
import { amountsToCsv } from '../lib/csv';
import { logIsEmpty, moneyScale } from '../lib/moneyUnits';
import { t } from '../lib/i18n';
import { chatsForBackup, useAi } from './aiStore';
import { sanitizeMoney, useMoney } from './moneyStore';
import { sanitizeSettings, useSettings } from './settingsStore';

/** What the backup carries, straight out of the stores. */
export function currentSnapshot(): BackupPayload {
  return {
    // Sanitized rather than spread: the live stores carry their action functions
    // alongside their values, and a JSON file with `setTheme: undefined` in it is
    // a file that says something untrue about the format.
    settings: sanitizeSettings(useSettings.getState()),
    money: sanitizeMoney(useMoney.getState()),
    aiChats: chatsForBackup(useAi.getState()),
  };
}

/** What a restore would replace, counted the way a file is. */
export function restorableCounts(): BackupCounts {
  return countPayload(currentSnapshot());
}

/** The file's text, ready to write or share. */
export function exportBackupText(now?: Date): string {
  return serializeBackup(currentSnapshot(), now);
}

/**
 * The amounts as a spreadsheet (`lib/csv.ts`), straight out of the store. The
 * money scale is the same rule `useMoneyScale` applies, read once rather than
 * subscribed to.
 */
export function exportCsvText(): string {
  const settings = useSettings.getState();
  const money = useMoney.getState();
  return amountsToCsv({
    amounts: money.amounts,
    accounts: money.accounts,
    categories: money.categories,
    scale: moneyScale({
      pinned: money.scale,
      empty: logIsEmpty(money.amounts, money.accounts),
      currency: settings.currencyCode,
    }),
    currency: settings.currencyCode,
  });
}

/** What a restore actually put on the phone — validated rows, not claimed ones. */
export interface AppliedCounts extends BackupCounts {
  settingsApplied: boolean;
}

/**
 * Write a parsed backup into the stores, replacing the money and the settings
 * (and the chats, when the file carries them), and nothing else.
 *
 * Throws, applying nothing, when the payload carries no money — `parseBackup`
 * refuses such a file first, so this is the guard for a caller that skipped it,
 * and it runs before the settings so a file's settings cannot arrive alone.
 *
 * Returns what survived each store's own validation. The counts a file states in
 * its envelope are what the exporting phone had; these are what this phone now
 * has, and when the two differ the screen reports THESE — a restore that quietly
 * drops eleven malformed amounts and says "412 restored" is how a user learns not
 * to trust the feature.
 */
export function applyBackup(payload: BackupPayload): AppliedCounts {
  // Not an object is not a log: `importMoney` would read it as an empty one.
  if (typeof payload.money !== 'object' || payload.money === null || Array.isArray(payload.money)) {
    throw new Error(t('That file has no expenses in it.', useSettings.getState().language));
  }

  /*
   * Only a settings object WITH something in it counts: `importSettings({})` is a
   * reset to defaults, and a file that says nothing about the settings — no
   * block, an empty one, or something that is not an object at all — must not
   * clobber them with nothing.
   */
  const fromFile =
    typeof payload.settings === 'object' &&
    payload.settings !== null &&
    !Array.isArray(payload.settings)
      ? (payload.settings as Record<string, unknown>)
      : {};
  const settingsApplied = Object.keys(fromFile).length > 0;
  if (settingsApplied) {
    /*
     * The file's settings, except what belongs to THIS PHONE: the backup folder
     * is a grant this phone holds (another phone's URI is a folder it has no
     * permission for, and every auto-backup after the restore failed), and the
     * day's file and last-backup time describe this phone's own files.
     */
    const here = useSettings.getState();
    const local = {
      autoBackupEnabled: here.autoBackupEnabled,
      autoBackupFolderUri: here.autoBackupFolderUri,
      autoBackupFile: here.autoBackupFile,
      lastBackupAt: here.lastBackupAt,
    };
    useSettings.getState().importSettings({ ...fromFile, ...local });
  }

  const applied: AppliedCounts = { settingsApplied };

  useMoney.getState().importMoney(payload.money);
  applied.amounts = useMoney.getState().amounts.length;

  // ABSENT IS NOT EMPTY: a file with no chats leaves this phone's alone.
  if (payload.aiChats != null) {
    applied.chats = useAi.getState().importChats(payload.aiChats);
  }

  return applied;
}
