/**
 * Haptics behind the user's switch.
 *
 * Every buzz in the app goes through here, for two reasons: `Vibration` in
 * Settings has to mean it everywhere (a switch that silences four of five call
 * sites is a bug report), and `expo-haptics` throws on devices with no vibrator
 * — which must never take a screen down with it.
 *
 * The vocabulary is deliberately tiny, and each entry means one thing:
 *
 *   press      a control was pressed — fired by the control itself
 *   tap        a control acknowledged a press
 *   commit     a choice that changes something: a row dropped, a language set
 *   undo       the same weight as `commit`, downward
 *   success    a check passed — the assistant's key answered
 *   celebrate  something reached 100% — a backup that landed
 *
 * ── ONE BUZZ PER TOUCH ──────────────────────────────────────────────────────
 *
 * `press` fires from `BubblePressable`, which is every button in the app, and
 * most screens ALSO call `tap()` in the same button's `onPress` — they were
 * written before the control buzzed by itself. Two selection ticks in a row
 * read as a stutter, so `tap` stands down when a `press` has just said the
 * same thing. The heavier cues never stand down.
 */

import * as Haptics from 'expo-haptics';

import { useSettings } from '../state/settingsStore';

function hapticsOn(): boolean {
  return useSettings.getState().hapticsEnabled;
}

/** When the last `press` fired, for `tap` to stand down behind. */
let lastPressAt = 0;
let lastTapAt = 0;
/** Covers the caller's own `tap()` in the same handler, and a quick double press. */
const PRESS_COVERS_MS = 350;

/** Timers of a pattern still playing, so a new one replaces rather than stacks. */
let pattern: ReturnType<typeof setTimeout>[] = [];

function play(steps: readonly [number, () => Promise<void>][]): void {
  for (const timer of pattern) clearTimeout(timer);
  pattern = steps.map(([at, buzz]) =>
    setTimeout(() => {
      if (hapticsOn()) buzz().catch(() => {});
    }, at),
  );
}

/** Any button, pressed. The lightest thing the phone can do. */
export function press(): void {
  if (!hapticsOn()) return;
  lastPressAt = Date.now();
  Haptics.selectionAsync().catch(() => {});
}

/** Light. A chip, a chevron, a start button — "I heard you". */
export function tap(): void {
  if (!hapticsOn()) return;
  const now = Date.now();
  if (now - lastPressAt < PRESS_COVERS_MS) return; // `press` already said it
  // A control that ticks for itself, inside a caller that also ticks: one tick.
  if (now - lastTapAt < 60) return;
  lastTapAt = now;
  Haptics.selectionAsync().catch(() => {});
}

/** Medium. A row dropped into place, a language chosen — the weight of a decision. */
export function commit(): void {
  if (!hapticsOn()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Light impact. An undo, a cancel — the same weight as `commit`, downward. */
export function undo(): void {
  if (!hapticsOn()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A check passed. Success rather than warning: the app never buzzes at anyone in alarm. */
export function success(): void {
  if (!hapticsOn()) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/**
 * 100%. A rising three-step and the success pattern on top of it:
 *
 *   0 ms light · 90 ms medium · 190 ms heavy · 330 ms success
 *
 * A crescendo rather than one long buzz, because a single vibration of any
 * length reads as an alarm; three steps that climb read as something filling up,
 * which is what just happened. Reserved for completions, so it keeps meaning
 * something.
 */
export function celebrate(): void {
  if (!hapticsOn()) return;
  play([
    [0, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)],
    [90, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)],
    [190, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)],
    [330, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)],
  ]);
}
