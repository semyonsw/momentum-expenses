import { beforeEach, describe, expect, it } from 'vitest';

import {
  applyBackup,
  currentSnapshot,
  exportBackupText,
  exportCsvText,
  restorableCounts,
} from './dataTransfer';
import { seedAccounts, seedCategories, useMoney } from './moneyStore';
import { DEFAULT_SETTINGS, useSettings } from './settingsStore';
import { sanitizeAi, useAi } from './aiStore';
import { parseBackup } from '../lib/backup';

/**
 * The two directions a backup moves, against the real stores: what the file
 * holds, that it comes back whole, and that a file from Momentum — the combined
 * 2.x backup this app was first filled from, or a 3.0.0 Expenses file — gives
 * up its money and settings and nothing else.
 */

const DAY = '2026-11-03';

const amount = (id: string, value: number) => ({
  id,
  categoryId: 'food',
  accountId: 'cash',
  direction: 'expense',
  value,
  when: { kind: 'day', date: DAY },
  note: '',
  createdAt: '2026-11-03T10:00:00.000Z',
});

/** A combined 2.x-shaped backup with one of everything. */
const combinedFile = () =>
  JSON.stringify({
    format: 'workout-tracker-backup',
    version: 2,
    exportedAt: '2026-11-03T20:00:00.000Z',
    settings: { language: 'en', restSecondsBetweenSets: 75, currencyCode: 'USD' },
    exercises: [{ id: 'ex_1' }],
    routines: [],
    workouts: [],
    tasks: { tasks: [{ id: 'task_file' }], log: {} },
    money: {
      accounts: seedAccounts,
      categories: seedCategories,
      amounts: [amount('amt_file', 4500)],
    },
    aiChats: {
      chats: {
        Workout: [{ id: 'w1', role: 'user', text: 'squat?', at: '2026-11-01T10:00:00.000Z' }],
        Tasks: [],
        Expenses: [{ id: 'e1', role: 'user', text: 'coffee?', at: '2026-11-01T10:00:00.000Z' }],
      },
      archive: { Workout: [], Tasks: [], Expenses: [] },
      proposals: {},
    },
  });

beforeEach(() => {
  useSettings.getState().importSettings(DEFAULT_SETTINGS);
  useMoney
    .getState()
    .importMoney({ accounts: seedAccounts, categories: seedCategories, amounts: [] });
  useAi.setState(sanitizeAi({}));
});

/* ------------------------------------------------------------------ */

describe('what the file holds', () => {
  it('the money and the settings, no training and no tasks', () => {
    const file = JSON.parse(exportBackupText());
    expect(file.money.accounts).toHaveLength(2);
    expect(file.settings).toBeTruthy();
    for (const key of ['workouts', 'exercises', 'routines', 'tasks', 'debriefs']) {
      expect(key in file).toBe(false);
    }
    expect(file.counts).toEqual({ amounts: 0, chats: 0 });
  });

  it('never writes the store actions into the file', () => {
    const file = JSON.parse(exportBackupText()) as { settings: Record<string, unknown> };
    // Every key in the file is one `Settings` declares — an action leaking
    // through would be exactly the key it does not.
    const declared = new Set(Object.keys(DEFAULT_SETTINGS));
    for (const key of Object.keys(file.settings)) expect(declared.has(key)).toBe(true);
    expect(Object.keys(file.settings).length).toBeGreaterThan(0);
    const money = (currentSnapshot().money ?? {}) as Record<string, unknown>;
    for (const value of Object.values(money)) expect(typeof value).not.toBe('function');
  });

  it('round-trips: an amount out to the file and back', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [amount('a1', 900)] });
    const text = exportBackupText();
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [] });

    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    const applied = applyBackup(parsed.envelope);
    expect(applied.amounts).toBe(1);
    expect(useMoney.getState().amounts.map((row) => row.id)).toEqual(['a1']);
  });

  it('counts what a restore would replace, for the confirmation sheet', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [amount('a1', 900)] });
    expect(restorableCounts()).toEqual({ amounts: 1, chats: 0 });
  });
});

describe('files from Momentum', () => {
  it('a combined 2.x backup restores the money, settings and Expenses chat only', () => {
    useMoney
      .getState()
      .importMoney({ categories: seedCategories, amounts: [amount('amt_phone', 100)] });
    const parsed = parseBackup(combinedFile());
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.counts).toEqual({ amounts: 1, chats: 1 });
    const applied = applyBackup(parsed.envelope);

    expect(applied).toEqual({ settingsApplied: true, amounts: 1, chats: 1 });
    expect(useMoney.getState().amounts.map((row) => row.id)).toEqual(['amt_file']);
    expect(useSettings.getState().currencyCode).toBe('USD');
    expect(useSettings.getState().language).toBe('en');
    expect(useAi.getState().chat.map((m) => m.id)).toEqual(['e1']);
    // Workout's settings are about a log this app does not keep: not kept.
    expect(useSettings.getState()).not.toHaveProperty('restSecondsBetweenSets');
  });

  it('a 3.0.0 Expenses backup restores as it was written', () => {
    const file = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      exportedAt: '2026-11-03T20:00:00.000Z',
      counts: { amounts: 1, chats: 0 },
      settings: { ...DEFAULT_SETTINGS, currencyCode: 'EUR', restSecondsBetweenSets: 90 },
      money: { accounts: seedAccounts, categories: seedCategories, amounts: [amount('a30', 300)] },
      aiChats: { chats: { Expenses: [] }, archive: { Expenses: [] }, proposals: {} },
    });
    const parsed = parseBackup(file);
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().amounts.map((row) => row.id)).toEqual(['a30']);
    expect(useSettings.getState().currencyCode).toBe('EUR');
  });

  it('a file with no money is refused by applyBackup too, before the settings change', () => {
    useSettings.setState({ language: 'en' });
    const tasksOnly = { settings: { currencyCode: 'XXX' }, tasks: { tasks: [], log: {} } };
    expect(() => applyBackup(tasksOnly)).toThrow('That file has no expenses in it.');
    expect(useSettings.getState().currencyCode).toBe(DEFAULT_SETTINGS.currencyCode);
  });

  it('an empty settings block does not reset the settings to defaults', () => {
    useSettings.getState().setCurrencyCode('GBP');
    const applied = applyBackup({ settings: {}, money: { categories: seedCategories } });
    expect(applied.settingsApplied).toBe(false);
    expect(useSettings.getState().currencyCode).toBe('GBP');
  });
});

describe('the CSV export reads the store', () => {
  it('amounts: in the pinned scale and the label the user counts in', () => {
    useSettings.setState({ currencyCode: 'USD' });
    useMoney.getState().importMoney({
      scale: 2,
      accounts: [{ id: 'cash', name: 'Cash', glyph: '💵', order: 0, opening: 0, archivedAt: null }],
      categories: [
        { id: 'food', name: 'Food', glyph: '🍜', direction: 'expense', order: 0, archivedAt: null },
      ],
      amounts: [
        {
          id: 'a1',
          categoryId: 'food',
          accountId: 'cash',
          direction: 'expense',
          value: 1250,
          when: { kind: 'day', date: '2026-10-03' },
          note: '',
          createdAt: '2026-10-03T10:00:00.000Z',
        },
      ],
    });
    expect(exportCsvText()).toContain('\r\n2026-10-03,Cash,expense,Food,-12.50,USD,,false\r\n');
  });
});

describe('what the assistant leaves out of a backup', () => {
  /*
   * Chats DO travel — a restored phone should open on the conversations it
   * had, past chats included. What must never travel is the key, the model
   * choice or the connection state: a restored phone tests its own key.
   */
  it('carries the chats and past chats, and nothing that looks like a key', () => {
    const marker = 'CHAT-MARKER-7f3kQ2';
    const past = 'PAST-CHAT-MARKER-9x';
    useAi
      .getState()
      .appendMessage({ id: 'p1', role: 'user', text: past, at: '2026-09-26T18:00:00.000Z' });
    useAi.getState().clearChat();
    useAi
      .getState()
      .appendMessage({ id: 'm1', role: 'user', text: marker, at: '2026-09-27T18:00:00.000Z' });
    useAi.getState().markReady(800);

    const text = exportBackupText();
    expect(text).toContain(marker);
    expect(text).toContain(past);
    expect(text).not.toContain('AIza');
    expect(text).not.toContain('gemini');
    expect(text).not.toContain('"status": "ready"');
    // Filed under the section name, as Momentum's readers expect.
    expect(JSON.parse(text).aiChats.chats.Expenses[0].id).toBe('m1');

    useAi.setState(sanitizeAi({}));
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.counts.chats).toBe(2);
    expect(applyBackup(parsed.envelope).chats).toBe(2);
    expect(useAi.getState().chat.map((m) => m.id)).toEqual(['m1']);
    expect(useAi.getState().archive[0].title).toBe(past);
    // The connection is the phone's own, not the file's.
    expect(useAi.getState().status).toBe('off');
  });

  it('leaves the chats alone when restoring a file that carries none', () => {
    useAi
      .getState()
      .appendMessage({ id: 'keep', role: 'user', text: 'keep me', at: '2026-09-27T18:00:00.000Z' });
    const parsed = parseBackup(JSON.stringify({ money: { categories: seedCategories } }));
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useAi.getState().chat.map((m) => m.id)).toEqual(['keep']);
  });
});

describe('the closed assistant card', () => {
  it('travels in a backup and comes back', () => {
    useSettings.getState().dismissAiCard('Expenses');
    const text = exportBackupText();
    useSettings.getState().importSettings(DEFAULT_SETTINGS);
    expect(useSettings.getState().aiCardsDismissed).toBeUndefined();

    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useSettings.getState().aiCardsDismissed).toEqual(['Expenses']);
  });

  it('a 2.x file that closed only the other sections’ cards shows this one', () => {
    const parsed = parseBackup(
      JSON.stringify({
        settings: { aiCardsDismissed: ['Workout', 'Tasks'] },
        money: { categories: seedCategories },
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useSettings.getState().aiCardsDismissed).toBeUndefined();
  });
});

describe('the engagement switch (Wave 3)', () => {
  it('travels in a backup and comes back on', () => {
    useSettings.getState().setEngagement(true);
    const text = exportBackupText();
    useSettings.getState().importSettings(DEFAULT_SETTINGS);
    expect(useSettings.getState().engagement).toBeUndefined();
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useSettings.getState().engagement).toBe(true);
  });
});

describe('the money scale (U25)', () => {
  it('a 2.2.0 backup with amounts imports them unchanged, in whole units', async () => {
    const { useMoney } = await import('./moneyStore');
    useMoney.getState().pinScale(2);
    const v220 = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      exercises: [],
      routines: [],
      workouts: [],
      money: {
        accounts: [{ id: 'cash', name: 'Cash', glyph: '💵', order: 0, opening: 0 }],
        categories: [{ id: 'food', name: 'Food', glyph: '🧊', order: 0, direction: 'expense' }],
        amounts: [
          {
            id: 'a1',
            categoryId: 'food',
            accountId: 'cash',
            direction: 'expense',
            value: 12500,
            when: { kind: 'day', date: '2026-09-01' },
            note: '',
            createdAt: '2026-09-01T10:00:00.000Z',
          },
        ],
      },
    });
    const parsed = parseBackup(v220, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);

    expect(useMoney.getState().amounts.map((amount) => amount.value)).toEqual([12500]);
    expect(useMoney.getState().scale).toBeUndefined();
  });

  it('a pinned scale travels in a backup and comes back', async () => {
    const { useMoney } = await import('./moneyStore');
    useMoney.getState().importMoney({});
    useMoney.getState().pinScale(2);
    const text = exportBackupText();
    useMoney.getState().importMoney({});
    expect(useMoney.getState().scale).toBeUndefined();

    const parsed = parseBackup(text, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().scale).toBe(2);
  });
});

describe('budgets (M1)', () => {
  it('travel in a backup and come back', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [] });
    useMoney.getState().setBudget('food', 80000, true);
    const text = exportBackupText();
    useMoney.getState().importMoney({});
    expect(useMoney.getState().budgets).toBeUndefined();

    const parsed = parseBackup(text, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().budgets).toEqual([
      { categoryId: 'food', monthly: 80000, alerts: true },
    ]);
  });

  it('a 2.2.0 backup, written before budgets existed, imports unchanged with none', () => {
    useMoney.getState().importMoney({});
    useMoney.getState().setBudget('food', 80000);
    const v220 = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      exercises: [],
      routines: [],
      workouts: [],
      money: {
        accounts: [{ id: 'cash', name: 'Cash', glyph: '💵', order: 0, opening: 1000 }],
        categories: [{ id: 'food', name: 'Food', glyph: '🧊', order: 0, direction: 'expense' }],
        amounts: [
          {
            id: 'a1',
            categoryId: 'food',
            accountId: 'cash',
            direction: 'expense',
            value: 12500,
            when: { kind: 'month', year: 2026, month: 8 },
            note: 'rent',
            createdAt: '2026-09-01T10:00:00.000Z',
          },
        ],
      },
    });
    const parsed = parseBackup(v220, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);

    const money = useMoney.getState();
    expect(money.budgets).toBeUndefined();
    expect(money.budgetAlertsFired).toBeUndefined();
    expect(money.amounts).toHaveLength(1);
    expect(money.amounts[0]).toMatchObject({ value: 12500, note: 'rent' });
    expect(money.accounts[0].opening).toBe(1000);
  });
});

describe('recurring payments (M2)', () => {
  it('travel in a backup with every answer, and come back', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [] });
    const id =
      useMoney.getState().addRecurring(
        {
          name: 'Rent',
          categoryId: 'family',
          accountId: 'cash',
          value: 150000,
          schedule: { kind: 'monthly', day: 5 },
          wholeMonth: true,
        },
        '2026-09-01',
      ) ?? '';
    useMoney.getState().confirmRecurring(id, '2026-09-05');
    useMoney.getState().skipRecurring(id, '2026-10-05');
    const before = useMoney.getState().recurring;
    const text = exportBackupText();
    useMoney.getState().importMoney({});
    expect(useMoney.getState().recurring).toBeUndefined();

    const parsed = parseBackup(text, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().recurring).toEqual(before);
    expect(useMoney.getState().amounts).toHaveLength(1);
  });

  it('a 2.2.0 backup imports unchanged, with none', () => {
    const v220 = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      exercises: [],
      routines: [],
      workouts: [],
      money: { categories: seedCategories, amounts: [] },
    });
    const parsed = parseBackup(v220, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().recurring).toBeUndefined();
    expect(useMoney.getState().categories.map((c) => c.id)).toEqual(
      seedCategories.map((c) => c.id),
    );
  });
});

describe('savings goals (M5)', () => {
  it('travel in a backup and come back', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [] });
    useMoney.getState().addGoal({
      name: 'Trip',
      glyph: '🚆',
      target: 200000,
      by: '2026-12-15',
      accountId: 'online',
    });
    const before = useMoney.getState().goals;
    const text = exportBackupText();
    useMoney.getState().importMoney({});
    expect(useMoney.getState().goals).toBeUndefined();

    const parsed = parseBackup(text, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().goals).toEqual(before);
  });

  it('a 2.2.0 backup imports unchanged, with none', () => {
    useMoney.getState().importMoney({ categories: seedCategories, amounts: [] });
    useMoney.getState().addGoal({
      name: 'Trip',
      glyph: '🚆',
      target: 200000,
      by: null,
      accountId: 'online',
    });
    const v220 = JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      exercises: [],
      routines: [],
      workouts: [],
      money: { categories: seedCategories, amounts: [] },
    });
    const parsed = parseBackup(v220, 'en');
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);
    expect(useMoney.getState().goals).toBeUndefined();
  });
});

/*
 * THE WEEKLY BACKUP'S KEYS. Every file a 2.5.x phone wrote carries
 * `autoBackupIntervalDays` and `autoBackupUris` in its settings. The interval is
 * gone and the rotation list is replaced by the day's file, and neither may stop
 * that file restoring ("Never break import of an old backup").
 */
describe('a backup from the weekly auto-backup era', () => {
  const v25 = (settings: Record<string, unknown>) =>
    JSON.stringify({
      format: 'workout-tracker-backup',
      version: 2,
      settings,
      exercises: [],
      routines: [],
      workouts: [],
      money: { categories: seedCategories, amounts: [] },
    });

  it('imports, keeps its real settings and drops the retired keys', () => {
    const parsed = parseBackup(
      v25({
        currencyCode: 'CHF',
        autoBackupEnabled: false,
        autoBackupFolderUri: 'content://tree/other-phone',
        autoBackupIntervalDays: 14,
        autoBackupUris: ['content://tree/other-phone/workout-tracker-auto-2026-09-01.json'],
        lastBackupAt: '2026-09-01T10:00:00.000Z',
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    const applied = applyBackup(parsed.envelope);

    expect(applied.settingsApplied).toBe(true);
    expect(useSettings.getState().currencyCode).toBe('CHF');
    const state = useSettings.getState() as unknown as Record<string, unknown>;
    expect(state.autoBackupIntervalDays).toBeUndefined();
    expect(state.autoBackupUris).toBeUndefined();
  });

  it('keeps THIS phone’s folder, day file and switch, not the file’s', () => {
    useSettings.getState().setAutoBackupFolder('content://tree/this-phone');
    const file = {
      uri: 'content://tree/this-phone/momentum-backup-2026-10-15.json',
      day: '2026-10-15',
    };
    useSettings.getState().recordBackup('2026-10-15T10:00:00.000Z', file);

    const parsed = parseBackup(
      v25({
        autoBackupEnabled: false,
        autoBackupFolderUri: 'content://tree/other-phone',
        autoBackupIntervalDays: 3,
        autoBackupFile: { uri: 'content://tree/other-phone/x.json', day: '2026-01-01' },
      }),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    applyBackup(parsed.envelope);

    expect(useSettings.getState().autoBackupFolderUri).toBe('content://tree/this-phone');
    expect(useSettings.getState().autoBackupFile).toEqual(file);
    expect(useSettings.getState().autoBackupEnabled).toBe(DEFAULT_SETTINGS.autoBackupEnabled);
  });

  it('writes no retired key into a new backup', () => {
    const text = exportBackupText();
    expect(text).not.toContain('autoBackupIntervalDays');
    expect(text).not.toContain('autoBackupUris');
  });
});
