/**
 * THE LAUNCH SCREEN'S CLOCK — what it shows as loaded, and when it may leave.
 *
 * The animated splash is not decoration over a wait: its chip is the money
 * store, and it ticks when that store has actually finished reading from disk.
 * Two things have to be decided, and both are decided here where they can be
 * tested:
 *
 *  1. WHEN THE CHIP TICKS. A store that finishes in 4 ms would tick before its
 *     chip has even faded in. So it ticks at the later of its own finish and the
 *     first SLOT (700 ms — the design's pacing).
 *
 *  2. WHEN THE SPLASH LEAVES. The store ticked and at least 2.3 s gone — the
 *     floor the choreography needs to read as one thing — or 6 s gone whatever
 *     the store says. The ceiling matters more than the floor: a store that never
 *     reports ready must not be a launch that never ends, and every screen behind
 *     this one already has its own state for data that could not be read.
 */

/** The earliest moment the chip may be shown ticked. */
export const LAUNCH_TICK_MS = 700;

/** Below this the splash never leaves. */
export const LAUNCH_FLOOR_MS = 2300;

/** Past this the splash always leaves. */
export const LAUNCH_CEILING_MS = 6000;

export interface LaunchInput {
  /** Whether the chip is ticked. */
  ready: boolean;
  elapsedMs: number;
}

export interface LaunchState {
  /** The ring around the mark, 0–1. */
  fraction: number;
  /** Start the exit now. */
  exit: boolean;
}

export function launchReady({ ready, elapsedMs }: LaunchInput): LaunchState {
  const exit = (ready && elapsedMs >= LAUNCH_FLOOR_MS) || elapsedMs >= LAUNCH_CEILING_MS;
  return { fraction: ready ? 1 : 0, exit };
}

/**
 * Whether the chip shows as ticked at `elapsedMs`, given when the store became
 * ready (ms since launch, or null while it has not).
 */
export function launchTicked(readyAtMs: number | null, elapsedMs: number): boolean {
  return readyAtMs != null && elapsedMs >= Math.max(readyAtMs, LAUNCH_TICK_MS);
}

/**
 * What the launch mark says: the app's name, the glyph its mark holds, and the
 * line under the name (an English key, translated where it is drawn).
 *
 * The name is the launcher label (`app.json`), untranslated: it is a name, not
 * a sentence, and the icon the user just tapped says it in English.
 */
export const LAUNCH_BRAND = {
  wordmark: 'Expenses',
  glyph: 'payments',
  tagline: 'Spend · save · count',
} as const;
