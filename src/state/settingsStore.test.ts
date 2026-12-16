import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, describe, expect, it } from 'vitest';

import { DEFAULT_SETTINGS, sanitizeSettings, useSettings, type Settings } from './settingsStore';

afterEach(() => {
  /*
   * `importSettings`, not `resetToDefaults`. The reset button deliberately KEEPS
   * the language and the granted backup folder — it is about defaults and
   * switches, not about a permission — so it is the wrong tool for isolating
   * tests from each other. This replaces every key.
   */
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
});

/** The live values outside React, without the actions. */
const currentSettings = (): Settings => sanitizeSettings(useSettings.getState());

describe('sanitizeSettings', () => {
  it('returns a complete object from nothing at all', () => {
    for (const input of [undefined, null, {}]) {
      expect(sanitizeSettings(input)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('fills keys a persisted blob from an older build would not have', () => {
    const result = sanitizeSettings({ currencyCode: 'USD' });
    expect(result.currencyCode).toBe('USD');
    expect(result.moneyTrendRange).toBe(DEFAULT_SETTINGS.moneyTrendRange);
    expect(Object.keys(result).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort());
  });

  it('drops the keys a Momentum 2.x blob carried for its other sections', () => {
    const result = sanitizeSettings({
      currencyCode: 'USD',
      restSecondsBetweenSets: 90,
      unitSystem: 'imperial',
      autoTickTasks: false,
    } as unknown as Partial<Settings>) as unknown as Record<string, unknown>;
    expect(result.currencyCode).toBe('USD');
    for (const key of ['restSecondsBetweenSets', 'unitSystem', 'autoTickTasks']) {
      expect(result).not.toHaveProperty(key);
    }
  });

  it('keeps booleans, treating only an explicit false as off', () => {
    expect(sanitizeSettings({ hapticsEnabled: false }).hapticsEnabled).toBe(false);
    expect(
      sanitizeSettings({ hapticsEnabled: undefined } as unknown as Partial<Settings>)
        .hapticsEnabled,
    ).toBe(true);
  });

  it('never writes an action to disk: partialize is the sanitizer', () => {
    const partialize = useSettings.persist.getOptions().partialize as (s: object) => object;
    for (const value of Object.values(partialize(useSettings.getState()))) {
      expect(typeof value).not.toBe('function');
    }
  });

  it('is stored under the key the installed app has always used', () => {
    expect(useSettings.persist.getOptions().name).toBe('settings');
    expect(useSettings.persist.getOptions().version).toBe(1);
  });
});

describe('the store', () => {
  it('resets the defaults, keeping the language and the appearance', () => {
    useSettings.setState({ currencyCode: 'USD', moneyDefaultInterval: 'year', themeId: 'custom' });
    useSettings.getState().resetToDefaults();
    expect(currentSettings().currencyCode).toBe(DEFAULT_SETTINGS.currencyCode);
    expect(currentSettings().moneyDefaultInterval).toBe(DEFAULT_SETTINGS.moneyDefaultInterval);
    expect(currentSettings().themeId).toBe('custom');
  });
});

describe('the backup stamp', () => {
  const file = { uri: 'content://f/momentum-backup-2026-09-02.json', day: '2026-09-02' };

  it('records when a backup landed and which file it is in', () => {
    useSettings.getState().recordBackup('2026-09-02T10:00:00.000Z', file);
    expect(useSettings.getState().lastBackupAt).toBe('2026-09-02T10:00:00.000Z');
    expect(useSettings.getState().autoBackupFile).toEqual(file);
  });

  it('keeps the file when a stamp comes without one', () => {
    useSettings.getState().recordBackup('2026-09-02T10:00:00.000Z', file);
    useSettings.getState().recordBackup('2026-09-03T10:00:00.000Z');
    expect(useSettings.getState().autoBackupFile).toEqual(file);
  });

  it('forgets the file when the folder changes, and keeps it when the same one is re-granted', () => {
    useSettings.getState().setAutoBackupFolder('content://tree/here');
    useSettings.getState().recordBackup('2026-09-02T10:00:00.000Z', file);
    // Access was lost and the user picked the same folder: overwrite, not a twin.
    useSettings.getState().setAutoBackupFolder('content://tree/here');
    expect(useSettings.getState().autoBackupFile).toEqual(file);
    // A different folder: that URI is a file somewhere else now.
    useSettings.getState().setAutoBackupFolder('content://tree/elsewhere');
    expect(useSettings.getState().autoBackupFile).toBeUndefined();
  });

  it('refuses an unparseable stamp rather than storing NaN', () => {
    useSettings.getState().recordBackup('not a date');
    expect(Number.isFinite(Date.parse(useSettings.getState().lastBackupAt ?? ''))).toBe(true);
  });

  it('survives Reset, like the folder', () => {
    useSettings.getState().setAutoBackupFolder('content://tree/here');
    useSettings.getState().recordBackup('2026-09-02T10:00:00.000Z', file);
    useSettings.getState().resetToDefaults();
    expect(useSettings.getState().autoBackupFile).toEqual(file);
  });
});

/*
 * THE RETIRED INTERVAL. Every phone that ran 2.5.x has `autoBackupIntervalDays`
 * and `autoBackupUris` in its settings blob, and so does every backup file it
 * wrote. Neither may break hydration or an import — the key is read past and
 * dropped, and the switch and the folder beside it survive.
 */
describe('settings from a build with the weekly backup', () => {
  const old = {
    ...DEFAULT_SETTINGS,
    autoBackupEnabled: true,
    autoBackupFolderUri: 'content://tree/primary%3ADownload',
    autoBackupIntervalDays: 7,
    autoBackupUris: ['content://tree/primary%3ADownload/workout-tracker-auto-2026-09-01.json'],
    lastBackupAt: '2026-09-01T10:00:00.000Z',
  } as unknown as Partial<Settings>;

  it('sanitizes to the current shape, dropping the retired keys', () => {
    const clean = sanitizeSettings(old) as unknown as Record<string, unknown>;
    expect(clean).not.toHaveProperty('autoBackupIntervalDays');
    expect(clean).not.toHaveProperty('autoBackupUris');
    expect(clean.autoBackupEnabled).toBe(true);
    expect(clean.autoBackupFolderUri).toBe('content://tree/primary%3ADownload');
    expect(clean.lastBackupAt).toBe('2026-09-01T10:00:00.000Z');
    expect(clean.autoBackupFile).toBeUndefined();
  });

  it('hydrates from the old blob on disk', async () => {
    await AsyncStorage.setItem('settings', JSON.stringify({ state: old, version: 1 }));
    await useSettings.persist.rehydrate();
    const state = useSettings.getState() as unknown as Record<string, unknown>;
    expect(state.autoBackupFolderUri).toBe('content://tree/primary%3ADownload');
    expect(state.autoBackupIntervalDays).toBeUndefined();
    expect(useSettings.persist.hasHydrated()).toBe(true);
  });

  it('imports through importSettings without a throw', () => {
    useSettings.getState().importSettings(old);
    expect(useSettings.getState().currencyCode).toBe(DEFAULT_SETTINGS.currencyCode);
  });
});

describe('the expenses settings', () => {
  it('trims, uppercases and caps the currency label', () => {
    useSettings.getState().setCurrencyCode('  usd ');
    expect(currentSettings().currencyCode).toBe('USD');

    useSettings.getState().setCurrencyCode('points');
    expect(currentSettings().currencyCode).toBe('POIN');
  });

  it('never lands empty — a bare number is not a total anybody can compare', () => {
    useSettings.getState().setCurrencyCode('   ');
    expect(currentSettings().currencyCode).toBe('AMD');
    expect(sanitizeSettings({ currencyCode: '' }).currencyCode).toBe('AMD');
    expect(
      sanitizeSettings({ currencyCode: 42 } as unknown as Partial<Settings>).currencyCode,
    ).toBe('AMD');
  });

  it('keeps the window and the direction to values the screen can render', () => {
    expect(sanitizeSettings({ moneyDefaultInterval: 'week' }).moneyDefaultInterval).toBe('week');
    expect(
      sanitizeSettings({ moneyDefaultInterval: 'decade' } as unknown as Partial<Settings>)
        .moneyDefaultInterval,
      // The DEFAULT, which is the day — the expenses section opens on "what did
      // I spend today", not on a month total. See `DEFAULT_SETTINGS`.
    ).toBe('day');
    expect(sanitizeSettings({ moneyDefaultDirection: 'income' }).moneyDefaultDirection).toBe(
      'income',
    );
    expect(
      sanitizeSettings({ moneyDefaultDirection: 'both' } as unknown as Partial<Settings>)
        .moneyDefaultDirection,
    ).toBe('expense');
  });

  it('round-trips through the store', () => {
    useSettings.getState().setMoneyDefaultInterval('day');
    useSettings.getState().setMoneyDefaultDirection('income');
    useSettings.getState().setMoneyTrendRange('quarter');
    expect(currentSettings().moneyDefaultInterval).toBe('day');
    expect(currentSettings().moneyDefaultDirection).toBe('income');
    expect(currentSettings().moneyTrendRange).toBe('quarter');
  });
});

describe('the language (3.1: English only)', () => {
  /*
   * 3.0.x shipped in Russian and wrote `language: 'ru'` into most blobs and
   * backups. That value must hydrate without a complaint and simply mean English
   * — a blob that failed validation here would open the app on defaults.
   */
  it('reads every stored language, Russian included, as English', () => {
    expect(DEFAULT_SETTINGS.language).toBe('en');
    expect(sanitizeSettings({ language: 'ru' } as unknown as Partial<Settings>).language).toBe(
      'en',
    );
    expect(sanitizeSettings({ language: 'en' }).language).toBe('en');
    expect(sanitizeSettings({ language: 'fr' } as unknown as Partial<Settings>).language).toBe(
      'en',
    );
    expect(sanitizeSettings({}).language).toBe('en');
  });

  it('keeps everything else in a 3.0.x Russian blob', () => {
    const old = sanitizeSettings({
      language: 'ru',
      languageChosen: true,
      currencyCode: 'USD',
    } as unknown as Partial<Settings>);
    expect(old).toMatchObject({ language: 'en', languageChosen: true, currencyCode: 'USD' });
  });

  // Carried, not dropped: a rollback to 3.0.x must not ask its question again.
  it('carries the old first-launch flag through, and through a reset', () => {
    expect(sanitizeSettings({}).languageChosen).toBe(false);
    expect(sanitizeSettings({ languageChosen: true }).languageChosen).toBe(true);
    useSettings.setState({ languageChosen: true, currencyCode: 'USD' });
    useSettings.getState().resetToDefaults();
    expect(useSettings.getState().languageChosen).toBe(true);
    expect(useSettings.getState().currencyCode).toBe(DEFAULT_SETTINGS.currencyCode);
  });
});

describe('the assistant card that was closed (U2)', () => {
  it('is absent by default and on a blob from 2.2.0, which had no such key', () => {
    expect(DEFAULT_SETTINGS.aiCardsDismissed).toBeUndefined();
    expect(sanitizeSettings({}).aiCardsDismissed).toBeUndefined();
    expect(sanitizeSettings(undefined).aiCardsDismissed).toBeUndefined();
  });

  it('keeps this app’s section once, and drops Momentum’s others and anything else', () => {
    expect(
      sanitizeSettings({
        aiCardsDismissed: ['Expenses', 'Tasks', 'Expenses', 'Garden'],
      } as unknown as Partial<Settings>).aiCardsDismissed,
    ).toEqual(['Expenses']);
    expect(
      sanitizeSettings({ aiCardsDismissed: ['Workout'] } as unknown as Partial<Settings>)
        .aiCardsDismissed,
    ).toBeUndefined();
    expect(
      sanitizeSettings({ aiCardsDismissed: 'Tasks' } as unknown as Partial<Settings>)
        .aiCardsDismissed,
    ).toBeUndefined();
  });

  it('persists the ✕, and a second ✕ changes nothing', () => {
    useSettings.getState().dismissAiCard('Expenses');
    useSettings.getState().dismissAiCard('Expenses');
    expect(currentSettings().aiCardsDismissed).toEqual(['Expenses']);
  });

  it('survives Reset settings to defaults — a closed card is not a timer', () => {
    useSettings.getState().dismissAiCard('Expenses');
    useSettings.getState().resetToDefaults();
    expect(currentSettings().aiCardsDismissed).toEqual(['Expenses']);
  });
});

describe('the engagement switch (Wave 3)', () => {
  it('is off by default and on a 2.2.0 blob, which had no such key', () => {
    expect(DEFAULT_SETTINGS.engagement).toBeUndefined();
    expect(sanitizeSettings({}).engagement).toBeUndefined();
    expect(sanitizeSettings(undefined).engagement).toBeUndefined();
  });

  it('only a literal true is on; junk and a stored false read as off', () => {
    expect(sanitizeSettings({ engagement: true }).engagement).toBe(true);
    for (const junk of [false, 'true', 1, null, {}]) {
      expect(
        sanitizeSettings({ engagement: junk } as unknown as Partial<Settings>).engagement,
      ).toBeUndefined();
    }
  });

  it('switching it off writes no key at all', () => {
    useSettings.getState().setEngagement(true);
    expect(currentSettings().engagement).toBe(true);
    useSettings.getState().setEngagement(false);
    expect(currentSettings().engagement).toBeUndefined();
    expect('engagement' in JSON.parse(JSON.stringify(currentSettings()))).toBe(false);
  });

  it('Reset every setting turns it off — it is a switch, and nothing it shows is stored', () => {
    useSettings.getState().setEngagement(true);
    useSettings.getState().resetToDefaults();
    expect(currentSettings().engagement).toBeUndefined();
  });
});
