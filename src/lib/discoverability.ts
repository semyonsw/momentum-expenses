/**
 * What can be found without being told (U11, U24).
 *
 * Two rules, and each one is a decision about where a control is SEEN, not
 * about what it does — every action here existed before this file did.
 *
 * ── A LONG PRESS ALWAYS HAS A MARK ────────────────────────────────────────
 *
 * Holding is the app's gesture for "the other thing about this" (a category's
 * own screen, renaming a subsection), and it was invisible: nothing on a chip or
 * a tile said a hold would do anything. So every surface that answers a hold now
 * carries a mark, and the mark is a target, opening exactly what the hold opens:
 *
 *   • the SELECTED account chip shows `⋯`; tapping it opens what the hold
 *     opens — the account's own edit sheet, whose danger zone holds `Archive`
 *     (redesign §6: Archive lives on the item's own surface and nowhere else,
 *     so the menu that used to offer it beside `Edit` had one row left, and a
 *     one-row menu is a tap in the way);
 *   • a category tile shows `›`; tapping it opens the category, as the hold does,
 *     and the tile itself still records an amount — the common act keeps the
 *     big target.
 *
 * Only the SELECTED chip gets the `⋯`. On every chip it would be six identical
 * marks in a row of six names, and the one you are editing is nearly always the
 * one you are reading. The others still answer a hold.
 *
 * `holdActions` and `cueActions` are two functions on purpose, though for now
 * they agree everywhere: the test that asserts they agree is what stops a later
 * row being added to one gesture and not the other. Rejected: an "ⓘ hold for
 * more" hint line under each surface (a sentence nobody reads twice, on every
 * screen) and moving the hold actions to a settings screen (further from the
 * thing they act on).
 *
 * ── THE SETTINGS ARE AT THE FOOT OF THE HISTORY ───────────────────────────
 *
 * The settings that shape the money (the trend range, the default direction)
 * were reachable only from Settings → a row. The history is where you notice
 * one of them is wrong, so its foot carries `Settings ›` (`SettingsFootRow`),
 * and Settings still leads with the same row.
 */

/* ------------------------------------------------------------------ */
/* Long-press surfaces and their visible marks (U11)                   */
/* ------------------------------------------------------------------ */

export type HoldSurface = 'moneyAccount' | 'moneyCategory';

export const HOLD_SURFACES: readonly HoldSurface[] = ['moneyAccount', 'moneyCategory'];

export type HoldAction =
  /** The account's own sheet: its name, its glyph and its danger zone. */
  | 'editAccount'
  /** The category's own screen. */
  | 'openCategory';

/** What the surface needs to know to decide its rows. */
export interface HoldContext {
  /** Live accounts. No hold row depends on it now; see `canArchiveAccount`. */
  liveAccounts?: number;
}

/** What holding the surface offers, in menu order. */
// `context` is kept in the signature: the test that holds the mark and the
// hold to the same rows runs every surface through the same contexts.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function holdActions(surface: HoldSurface, context: HoldContext = {}): HoldAction[] {
  return surface === 'moneyAccount' ? ['editAccount'] : ['openCategory'];
}

/**
 * Whether an account's danger zone offers `Archive`. Only while ANOTHER live
 * account exists: every amount names an account, so the last live one has
 * nowhere to hand its money to (the store refuses it too). Delete is never
 * offered — the store has no delete, and an account's amounts are in every
 * total they ever reached.
 */
export function canArchiveAccount(liveAccounts: number): boolean {
  return liveAccounts > 1;
}

/** The glyph that says "this answers a hold". */
export type HoldCue = 'more' | 'chevron';

export function holdCue(surface: HoldSurface): HoldCue {
  return surface === 'moneyAccount' ? 'more' : 'chevron';
}

/** What tapping the mark offers — the hold's actions, every one of them. */
export function cueActions(surface: HoldSurface, context: HoldContext = {}): HoldAction[] {
  return holdActions(surface, context);
}
