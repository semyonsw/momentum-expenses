import { describe, expect, it } from 'vitest';

import { addSpare, dropGone, initialBuilds, nextSpare, reconcileBuilds } from './stageBuilds';

/**
 * The pre-built sections, as bookkeeping. The rule worth pinning is the one that
 * keeps a spare invisible as an optimisation: a section you LEFT is never
 * reused, so coming back always finds a build that has never been shown.
 */
describe('reconcileBuilds', () => {
  it('keeps a spare’s id when it goes live, so the early mount is the one shown', () => {
    const stage = addSpare(initialBuilds('Expenses'), 'Settings');
    const settingsId = stage.builds.Settings?.id;
    const sliding = reconcileBuilds(stage, ['Expenses', 'Settings']);
    expect(sliding.builds.Settings).toEqual({ id: settingsId, seen: true });
    expect(sliding.builds.Expenses).toEqual({ id: 0, seen: true });
  });

  it('drops a section once it is left, and builds a fresh one for the way back', () => {
    const stage = reconcileBuilds(addSpare(initialBuilds('Expenses'), 'Settings'), [
      'Expenses',
      'Settings',
    ]);
    const settled = reconcileBuilds(stage, ['Settings']);
    expect(settled.builds.Expenses).toBeUndefined();
    const back = reconcileBuilds(settled, ['Settings', 'Expenses']);
    expect(back.builds.Expenses?.id).not.toBe(0);
  });

  it('keeps a left section mounted until the stage is idle, then drops it', () => {
    const sliding = reconcileBuilds(initialBuilds('Expenses'), ['Expenses', 'Settings']);
    const settled = reconcileBuilds(sliding, ['Settings']);
    expect(settled.gone).toEqual([{ route: 'Expenses', id: 0 }]);
    /* Coming straight back gets a new build beside the old one, never the old one. */
    const back = reconcileBuilds(settled, ['Settings', 'Expenses']);
    expect(back.builds.Expenses?.id).not.toBe(0);
    expect(back.gone).toEqual([{ route: 'Expenses', id: 0 }]);
    const dropped = dropGone(back);
    expect(dropped.gone).toEqual([]);
    expect(dropGone(dropped)).toBe(dropped);
  });

  it('builds a live root that has no spare', () => {
    const opened = reconcileBuilds(initialBuilds('Expenses'), ['Expenses', 'Settings']);
    expect(opened.builds.Settings?.seen).toBe(true);
  });

  it('returns the same object when nothing changed', () => {
    const stage = addSpare(initialBuilds('Settings'), 'Expenses');
    expect(reconcileBuilds(stage, ['Settings'])).toBe(stage);
  });

  it('never hands two builds the same id', () => {
    let stage = initialBuilds('Expenses');
    stage = addSpare(stage, 'Settings');
    stage = reconcileBuilds(stage, ['Settings']);
    stage = reconcileBuilds(stage, ['Settings', 'Expenses']);
    const ids = Object.values(stage.builds).map((build) => build?.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('nextSpare', () => {
  it('builds the other root, then stops', () => {
    let stage = initialBuilds('Expenses');
    expect(nextSpare(stage, 'Expenses')).toBe('Settings');
    stage = addSpare(stage, 'Settings');
    expect(nextSpare(stage, 'Expenses')).toBeNull();
    expect(nextSpare(initialBuilds('Settings'), 'Settings')).toBe('Expenses');
  });

  it('does not rebuild a section that is already mounted', () => {
    const stage = addSpare(initialBuilds('Expenses'), 'Settings');
    expect(addSpare(stage, 'Settings')).toBe(stage);
  });
});
