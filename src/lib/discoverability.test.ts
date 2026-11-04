import { describe, expect, it } from 'vitest';

import {
  HOLD_SURFACES,
  canArchiveAccount,
  cueActions,
  holdActions,
  holdCue,
} from './discoverability';

/**
 * The marks on long-press surfaces. The one that matters: no hold offers
 * something its mark does not.
 */

describe('long-press surfaces (U11)', () => {
  const contexts = [{}, { liveAccounts: 1 }, { liveAccounts: 2 }, { liveAccounts: 5 }];

  it('every surface that answers a hold carries a visible mark', () => {
    for (const surface of HOLD_SURFACES) {
      expect(holdActions(surface).length).toBeGreaterThan(0);
      expect(holdCue(surface)).toBeTruthy();
    }
  });

  it('a mark opens every action the hold offers, and only those', () => {
    for (const surface of HOLD_SURFACES) {
      for (const context of contexts) {
        expect(cueActions(surface, context)).toEqual(holdActions(surface, context));
      }
    }
  });

  it('the account ⋯ matches the hold: its own edit sheet, where Archive lives (redesign §6)', () => {
    for (const liveAccounts of [1, 3]) {
      expect(holdCue('moneyAccount')).toBe('more');
      expect(holdActions('moneyAccount', { liveAccounts })).toEqual(['editAccount']);
      expect(cueActions('moneyAccount', { liveAccounts })).toEqual(['editAccount']);
    }
  });

  it("an account's danger zone archives only with another live account to fall back to", () => {
    expect(canArchiveAccount(1)).toBe(false);
    expect(canArchiveAccount(2)).toBe(true);
    expect(canArchiveAccount(5)).toBe(true);
  });

  it('the category › opens the category, as the hold does', () => {
    expect(holdCue('moneyCategory')).toBe('chevron');
    expect(cueActions('moneyCategory')).toEqual(['openCategory']);
  });
});
