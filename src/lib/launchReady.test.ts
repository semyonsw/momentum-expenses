import { describe, expect, it } from 'vitest';

import {
  LAUNCH_BRAND,
  LAUNCH_CEILING_MS,
  LAUNCH_FLOOR_MS,
  launchReady,
  launchTicked,
} from './launchReady';

/**
 * The launch screen's two decisions: whether the chip is ticked, and whether it
 * may leave. A splash that leaves too early is a flash of a half-built screen;
 * one that never leaves is an app that does not open.
 */

describe('the ring', () => {
  it('is empty until the store is ready, and full after', () => {
    expect(launchReady({ ready: false, elapsedMs: 100 }).fraction).toBe(0);
    expect(launchReady({ ready: true, elapsedMs: 100 }).fraction).toBe(1);
  });
});

describe('the floor', () => {
  it('does not leave before 2.3 s even when the store is ready', () => {
    expect(launchReady({ ready: true, elapsedMs: 2299 }).exit).toBe(false);
  });

  it('leaves at 2.3 s once the store is ready', () => {
    expect(launchReady({ ready: true, elapsedMs: LAUNCH_FLOOR_MS }).exit).toBe(true);
  });

  it('waits past the floor for a store that is still loading', () => {
    expect(launchReady({ ready: false, elapsedMs: 4000 }).exit).toBe(false);
  });
});

describe('the ceiling', () => {
  it('leaves at 6 s whatever the store says', () => {
    expect(launchReady({ ready: false, elapsedMs: LAUNCH_CEILING_MS }).exit).toBe(true);
  });
});

describe('the tick', () => {
  it('ticks nothing before the store is ready', () => {
    expect(launchTicked(null, 5000)).toBe(false);
  });

  it('paces a store that finishes at once to the first slot', () => {
    expect(launchTicked(5, 699)).toBe(false);
    expect(launchTicked(5, 700)).toBe(true);
  });

  it('ticks a late store the moment it finishes, not at its slot', () => {
    expect(launchTicked(3000, 2999)).toBe(false);
    expect(launchTicked(3000, 3000)).toBe(true);
  });
});

describe('the brand', () => {
  it('names the app as its launcher does', () => {
    expect(LAUNCH_BRAND.wordmark).toBe('Expenses');
  });
});
