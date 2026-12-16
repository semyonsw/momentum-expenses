import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_SETTINGS,
  onSettingsHydrationFailed,
  sanitizeSettings,
  settingsHydrationFailed,
  useSettings,
} from './settingsStore';

/**
 * The settings through a relaunch, run for real against the storage stub.
 *
 * `settingsStore.test.ts` pins `sanitizeSettings` key by key. What it does not
 * do is put a whole changed configuration down and pick it up again, or hand
 * `rehydrate` the blobs a real phone can have on it: the 3.0.0 build's (which
 * still carried Momentum's workout and task settings), one that was cut off
 * half-way through a write, one that is not JSON at all. Each of those is a
 * launch, and a launch that comes up on the wrong currency — or on a blank
 * screen — is the bug this store's rule 2 exists to prevent.
 *
 * One test below makes the read fail on purpose, and the flag that records it is
 * module state with no reset. It is the LAST test in the file for that reason;
 * vitest gives every file its own module graph, so nothing else ever sees it.
 */

afterEach(async () => {
  vi.restoreAllMocks();
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
  await AsyncStorage.removeItem('settings');
});

async function relaunch() {
  const blob = await AsyncStorage.getItem('settings');
  if (!blob) throw new Error('nothing was written');
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
  await AsyncStorage.setItem('settings', blob);
  await useSettings.persist.rehydrate();
}

const stored = (state: unknown) =>
  AsyncStorage.setItem('settings', JSON.stringify({ version: 1, state }));

describe('a configured phone, relaunched', () => {
  it('reads back every setting it wrote', async () => {
    const s = useSettings.getState();
    // 3.0.x's language answer, carried through untouched (no action writes it now).
    useSettings.setState({ language: 'en', languageChosen: true });
    s.setTheme('custom');
    s.setCurrencyCode('usd');
    s.setMoneyDefaultInterval('month');
    s.setMoneyDefaultDirection('income');
    s.setMoneyTrendRange('year');
    s.setEngagement(true);
    s.dismissAiCard('Expenses');

    const before = sanitizeSettings(useSettings.getState());
    await relaunch();
    expect(sanitizeSettings(useSettings.getState())).toEqual(before);
    // A few spelled out, so a failure says which one went missing.
    expect(useSettings.getState()).toMatchObject({
      language: 'en',
      languageChosen: true,
      themeId: 'custom',
      currencyCode: 'USD',
      moneyDefaultInterval: 'month',
      moneyDefaultDirection: 'income',
      moneyTrendRange: 'year',
      engagement: true,
      aiCardsDismissed: ['Expenses'],
    });
  });

  it('keeps the actions working after a relaunch — they are never read from disk', async () => {
    useSettings.getState().setCurrencyCode('EUR');
    await relaunch();
    useSettings.getState().setCurrencyCode('gbp');
    expect(useSettings.getState().currencyCode).toBe('GBP');
  });
});

describe('older and damaged blobs', () => {
  it('the 3.0.0 blob on the phone comes up with every money setting it had', async () => {
    // What the 3.0.0 Expenses build wrote: Momentum's whole Settings shape.
    await stored({
      language: 'en',
      languageChosen: true,
      currencyCode: 'USD',
      moneyDefaultInterval: 'week',
      moneyDefaultDirection: 'income',
      moneyTrendRange: 'quarter',
      autoBackupEnabled: true,
      autoBackupFolderUri: 'content://tree/primary%3ADownload',
      autoBackupFile: {
        uri: 'content://tree/primary%3ADownload/momentum-expenses-backup-2026-11-03.json',
        day: '2026-11-03',
      },
      lastBackupAt: '2026-11-03T10:00:00.000Z',
      aiCardsDismissed: ['Expenses'],
      restSecondsBetweenSets: 90,
      soundEnabled: true,
      gyms: [{ id: 'g1', name: 'Home', platesKg: [10] }],
      shareToHealthConnect: false,
    });
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({
      language: 'en',
      languageChosen: true,
      currencyCode: 'USD',
      moneyDefaultInterval: 'week',
      moneyDefaultDirection: 'income',
      moneyTrendRange: 'quarter',
      autoBackupFolderUri: 'content://tree/primary%3ADownload',
      lastBackupAt: '2026-11-03T10:00:00.000Z',
      aiCardsDismissed: ['Expenses'],
    });
    expect(useSettings.getState().autoBackupFile?.day).toBe('2026-11-03');
    expect(useSettings.getState()).not.toHaveProperty('restSecondsBetweenSets');
  });

  it('a half-written blob fills every missing key from the defaults', async () => {
    await stored({ hapticsEnabled: false });
    await useSettings.persist.rehydrate();
    const state = sanitizeSettings(useSettings.getState());
    expect(state).toEqual({ ...sanitizeSettings(DEFAULT_SETTINGS), hapticsEnabled: false });
  });

  it('junk in every key comes up on the defaults', async () => {
    await stored({
      currencyCode: 42,
      moneyDefaultInterval: 'decade',
      moneyDefaultDirection: null,
      moneyTrendRange: {},
      themeId: [],
      lastBackupAt: 'yesterday',
    });
    await useSettings.persist.rehydrate();
    const s = useSettings.getState();
    expect([
      s.currencyCode,
      s.moneyDefaultInterval,
      s.moneyDefaultDirection,
      s.moneyTrendRange,
      s.themeId,
      s.lastBackupAt,
    ]).toEqual([
      DEFAULT_SETTINGS.currencyCode,
      DEFAULT_SETTINGS.moneyDefaultInterval,
      DEFAULT_SETTINGS.moneyDefaultDirection,
      DEFAULT_SETTINGS.moneyTrendRange,
      DEFAULT_SETTINGS.themeId,
      undefined,
    ]);
  });

  it('a state that is not an object comes up on the defaults', async () => {
    await stored('nonsense');
    await useSettings.persist.rehydrate();
    expect(sanitizeSettings(useSettings.getState())).toEqual(sanitizeSettings(DEFAULT_SETTINGS));
  });
});

describe('a read that fails', () => {
  it('is reported, the defaults stand, and the listener hears it once', async () => {
    const heard = vi.fn();
    const off = onSettingsHydrationFailed(heard);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    useSettings.getState().importSettings(DEFAULT_SETTINGS);
    expect(settingsHydrationFailed()).toBe(false);

    await AsyncStorage.setItem('settings', '{"version":1,"state":{"curr');
    await useSettings.persist.rehydrate();

    expect(settingsHydrationFailed()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(useSettings.getState().currencyCode).toBe(DEFAULT_SETTINGS.currencyCode);
    off();
  });
});
