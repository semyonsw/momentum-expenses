import { describe, expect, it } from 'vitest';

import { THEME_PRESETS } from './theme';
import { describeAiStatus, describeAutoBackup, describeOpensOn, rowsOf } from './settingsHome';

describe('Settings rows (3.1)', () => {
  it('says where Finance opens in two words', () => {
    expect(describeOpensOn('day', 'expense')).toBe('Day, expenses');
    expect(describeOpensOn('all', 'income')).toBe('All time, incomes');
  });

  it('calls the AI connected only once a key has passed', () => {
    expect(describeAiStatus('ready')).toEqual({ text: 'Connected', tone: 'accent' });
    expect(describeAiStatus('error').tone).toBe('coral');
    // A test still running has not passed.
    expect(describeAiStatus('testing').text).toBe('Not set up');
    expect(describeAiStatus('off').text).toBe('Not set up');
  });

  it('names the missing fact of the automatic backup, or where it goes', () => {
    expect(describeAutoBackup(false, null)).toBe('Off');
    expect(describeAutoBackup(false, 'Download')).toBe('Off · folder: Download');
    expect(describeAutoBackup(true, null)).toBe('Needs a folder');
    expect(describeAutoBackup(true, 'Documents / Momentum')).toBe(
      'After every change · Documents / Momentum',
    );
  });

  it('lays the eight presets out as two rows of four', () => {
    const rows = rowsOf(THEME_PRESETS, 4);
    expect(rows.map((row) => row.length)).toEqual([4, 4]);
    expect(rows.flat()).toEqual([...THEME_PRESETS]);
    expect(rowsOf([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(rowsOf([1, 2], 0)).toEqual([[1], [2]]);
  });
});
