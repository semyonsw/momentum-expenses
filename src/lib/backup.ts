/**
 * The backup file: what goes in it, and what it takes to trust one coming back.
 *
 *   {
 *     "format": "workout-tracker-backup",
 *     "version": 2,
 *     "exportedAt": "2026-08-19T09:12:44.001Z",
 *     "counts": { "amounts": 412, "chats": 3 },
 *     "settings": { ... },
 *     "money":    { "accounts": [ ... ], "categories": [ ... ], "amounts": [ ... ] },
 *     "aiChats":  { "chats": { "Expenses": [ ... ] }, "archive": { ... }, "proposals": {} }
 *   }
 *
 * ── ONE FORMAT, SHARED WITH MOMENTUM ───────────────────────────────────────
 *
 * This app was split out of Momentum at 3.0.0, and Momentum's file carried three
 * logs — training, daily tasks and the money — in one envelope. This app writes
 * the same envelope with only the money in it, and reads any file in the format:
 * a combined Momentum 2.x backup, or a file from the 3.0.0 Expenses build. From
 * either it takes the money, the settings and the Expenses chats, and leaves the
 * rest of the file unread. A file with no money in it is refused in words rather
 * than "restored" as zero rows — and refused BEFORE its settings are applied, so
 * a file that had nothing else to give cannot change the theme on its own.
 *
 * WHY THIS EXISTS. Everything the user owns lives in a handful of AsyncStorage
 * keys on one phone. An uninstall, a wiped device, a new phone, or a debug build
 * installed over a release one takes all of it. A backup is the only thing
 * standing between a year of spending and a factory reset.
 *
 * ── THREE RULES ─────────────────────────────────────────────────────────────
 *
 *  1. THE FILE IS THE FORMAT, AND IT IS READABLE. Pretty-printed JSON with the same
 *     field names the app's own types use. Not because a human should have to edit
 *     it, but because a backup you cannot read is a backup you cannot check, and
 *     one you cannot check is a promise rather than a file.
 *
 *  2. EXPORT WRITES THE ROWS AS THEY ARE STORED. No reshaping, no summarising, no
 *     dropping of fields that "look derived".
 *
 *  3. IMPORT TRUSTS NOTHING. This module only opens the ENVELOPE — is it JSON, is it
 *     ours, is it from a version we understand — and hands the collections on as
 *     `unknown`. Every row inside is validated by the store that owns it, by the
 *     same guards that already run on every rehydration from disk (`moneyStore`,
 *     `settingsStore`, `aiStore`). There is exactly one validator per shape in this
 *     app, and a file off a user's SD card is not the place to add a second one
 *     that can disagree with it.
 */

import { plural, t, type Language, type PluralForms } from './i18n';

/**
 * The `format` field. A file without it is not ours; a file with it might be.
 * Still `workout-tracker-backup`: it names the FORMAT, which predates this app,
 * and a second name would be a file Momentum's builds refuse.
 */
export const BACKUP_FORMAT = 'workout-tracker-backup';

/**
 * The envelope version, NOT the app version.
 *
 * Bumped only when the shape around the collections changes. A file from a FUTURE
 * version is refused rather than half-read: the one thing worse than not restoring
 * a backup is restoring three quarters of it and reporting success.
 *
 * 2 — the money joined the file (Momentum 2.x). This app's file is a version-2
 * envelope with Momentum's training collections ABSENT, which every Momentum
 * reader already handles: its Workout app refuses the file rather than restoring
 * it as an empty training log.
 */
export const BACKUP_VERSION = 2;

/** Human-readable row counts. Written for the reader; never trusted on the way in. */
export interface BackupCounts {
  /**
   * ABSENT rather than zero when the payload does not carry the money — a count
   * of `0 amounts` would read as "this restore will empty the log".
   */
  amounts?: number;
  /** AI conversations (open + past), when the file carries them. */
  chats?: number;
}

/**
 * What export writes. Typed loosely on purpose — see rule 3: this module's job
 * is the envelope, and the stores own the rows.
 */
export interface BackupPayload {
  settings: unknown;
  /**
   * The money log, whole: `{ accounts, categories, amounts, … }` exactly as the
   * store holds it. Optional on the type because a file is checked for it, and
   * absent means absent — `applyBackup` never reads a missing log as "replace
   * the money with nothing".
   */
  money?: unknown;
  /**
   * The AI conversations: `{ chats, archive, proposals }`, keyed by section as
   * Momentum wrote them. Optional and absent-means-absent; never the key, which
   * lives in the keystore.
   */
  aiChats?: unknown;
}

export interface BackupEnvelope extends BackupPayload {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  counts: BackupCounts;
}

export type ParseResult =
  | { ok: true; envelope: BackupEnvelope; counts: BackupCounts }
  /** `error` is shown to the user verbatim, so it is written as a sentence. */
  | { ok: false; error: string };

/** The section this app's chats are filed under, in a file and on disk. */
const AI_SECTION = 'Expenses';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * The assistant's blob with only this app's chats in it. A combined Momentum
 * file carries the Workout and Tasks conversations too; they are about logs this
 * app does not keep, so they are neither counted nor restored.
 */
function ownAiChats(aiChats: unknown): unknown {
  if (!isRecord(aiChats)) return aiChats;
  const pick = (group: unknown) => ({
    [AI_SECTION]: asArray(isRecord(group) ? group[AI_SECTION] : undefined),
  });
  return { ...aiChats, chats: pick(aiChats.chats), archive: pick(aiChats.archive) };
}

/* ------------------------------------------------------------------ */
/* Write                                                               */
/* ------------------------------------------------------------------ */

/**
 * How many rows a log holds.
 *
 * TOTAL over `unknown`, because the same function counts a file somebody found on
 * an SD card and the stores on this phone — and a count that only works on
 * well-formed input is a count that throws at the one moment it is needed.
 */
function countList(section: unknown, key: string): number {
  if (!isRecord(section)) return 0;
  const rows = section[key];
  return Array.isArray(rows) ? rows.length : 0;
}

/** Open chats with anything in them, plus past chats — total over `unknown`. */
function countAiChats(section: unknown): number {
  if (!isRecord(section)) return 0;
  const { chats, archive } = section;
  let count = 0;
  for (const group of [chats, archive]) {
    if (!isRecord(group)) continue;
    for (const list of Object.values(group)) {
      if (!Array.isArray(list)) continue;
      count += group === chats ? (list.length > 0 ? 1 : 0) : list.length;
    }
  }
  return count;
}

/** Count what a payload actually holds, rather than what it claims to. */
export function countPayload(payload: BackupPayload): BackupCounts {
  const counts: BackupCounts = {};
  if (payload.money != null) counts.amounts = countList(payload.money, 'amounts');
  if (payload.aiChats != null) counts.chats = countAiChats(payload.aiChats);
  return counts;
}

function buildBackupEnvelope(payload: BackupPayload, now: Date = new Date()): BackupEnvelope {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    counts: countPayload(payload),
    ...payload,
  };
}

/**
 * The file's text. Two-space indented — see rule 1.
 *
 * A year of spending is a few hundred kilobytes either way, and the cost of
 * indentation is bytes on a disk that has gigabytes of them.
 */
export function serializeBackup(payload: BackupPayload, now?: Date): string {
  return `${JSON.stringify(buildBackupEnvelope(payload, now), null, 2)}\n`;
}

/*
 * The FILE NAME is not decided here: there is one backup file per day, written
 * after every change and by both buttons, and `lib/autoBackup.ts` names it
 * (`momentum-expenses-backup-<day>.json`). Older files in the folder — Momentum's
 * `momentum-backup-<day>.json` among them — are left where they are: this module
 * never deletes a file it does not name.
 */

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

/**
 * Open the envelope, or say why it can't be opened.
 *
 * Refuses in four cases and repairs everything else:
 *
 *   • not JSON at all — the usual cause is a half-copied paste
 *   • from a NEWER envelope version, which may mean fields this build would drop
 *   • ours, and empty
 *   • no money in it: a perfectly good Momentum Tasks or Workout file, or a JSON
 *     file that is simply something else. Said in words rather than "restored"
 *     as zero rows, which would read as success
 *
 * What comes back is the file CUT TO WHAT THIS APP KEEPS — the settings, the
 * money and the Expenses chats — and so are its counts: the confirmation sheet
 * states what will be restored, not what else the file happens to hold.
 *
 * A missing `format` on a file that does carry the money is accepted: a backup
 * hand-edited into a file with the log intact is still a backup, and the rows
 * themselves are validated downstream either way.
 */
export function parseBackup(text: string, lang: Language = 'en'): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: t('That is not valid JSON — the file or the paste is incomplete.', lang),
    };
  }

  if (!isRecord(raw)) {
    return { ok: false, error: t('That file holds something other than a backup.', lang) };
  }

  const version = typeof raw.version === 'number' && Number.isFinite(raw.version) ? raw.version : 1;
  if (version > BACKUP_VERSION) {
    return {
      ok: false,
      error: t(
        'That backup was written by a newer version of the app (format {version}). Update the app first.',
        lang,
        { version },
      ),
    };
  }

  if (raw.money == null) {
    // Anything Momentum ever wrote carries at least one log; a file of ours with
    // none of them is empty, and anything else is simply not about money.
    const carriesAnything =
      Array.isArray(raw.exercises) ||
      Array.isArray(raw.routines) ||
      Array.isArray(raw.workouts) ||
      raw.tasks != null;
    return {
      ok: false,
      error:
        raw.format === BACKUP_FORMAT && !carriesAnything
          ? t('That backup is empty — there is nothing in it to restore.', lang)
          : t('That file has no expenses in it.', lang),
    };
  }

  // A `money` that is not an object holds no log, and `importMoney` would read it
  // as an EMPTY one — every amount on the phone replaced by nothing. Refused
  // here, while the user is still looking at a sheet and not at an empty grid.
  if (!isRecord(raw.money)) {
    return { ok: false, error: t('That file has no expenses in it.', lang) };
  }

  const payload: BackupPayload = {
    settings: raw.settings ?? null,
    money: raw.money,
    // Absent stays absent: `applyBackup` reads the difference to decide whether
    // to touch the chats at all.
    ...(raw.aiChats != null ? { aiChats: ownAiChats(raw.aiChats) } : {}),
  };
  const counts = countPayload(payload);

  return {
    ok: true,
    counts,
    envelope: {
      format: BACKUP_FORMAT,
      version,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      counts,
      ...payload,
    },
  };
}

/** "412 amounts · 3 AI chats" — one line for a sheet. */
export function describeCounts(counts: BackupCounts, lang: Language = 'en'): string {
  /*
   * The counted noun goes through `plural`, not through an appended `s`: Russian
   * has three forms of every one of these words and none of them is the singular
   * with a letter on the end. `few` is the Russian-only form, so it is the
   * Russian word.
   */
  const counted = (n: number, forms: PluralForms) =>
    t('{count} {noun}', lang, { count: n, noun: plural(n, lang, forms) });

  const parts: string[] = [];
  // Only when the file actually carries them — see `BackupCounts`.
  if (counts.amounts != null) {
    parts.push(
      counted(counts.amounts, { one: t('amount', lang), few: 'суммы', many: t('amounts', lang) }),
    );
  }
  if (counts.chats != null && counts.chats > 0) {
    parts.push(
      counted(counts.chats, {
        one: t('AI chat', lang),
        few: 'чата с ИИ',
        many: t('AI chats', lang),
      }),
    );
  }
  return parts.join(' · ');
}
