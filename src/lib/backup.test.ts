import { describe, expect, it } from 'vitest';

import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  countPayload,
  describeCounts,
  parseBackup,
  serializeBackup,
  type BackupPayload,
} from './backup';

const money = {
  accounts: [{ id: 'cash' }],
  categories: [{ id: 'food' }],
  amounts: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }],
};

const payload = (over: Partial<BackupPayload> = {}): BackupPayload => ({
  settings: { currencyCode: 'AMD' },
  money,
  ...over,
});

/* ------------------------------------------------------------------ */

describe('the envelope', () => {
  it('states the format and the version, so a reader knows what it is holding', () => {
    const file = JSON.parse(serializeBackup(payload()));

    expect(file.format).toBe(BACKUP_FORMAT);
    expect(file.format).toBe('workout-tracker-backup');
    expect(file.version).toBe(BACKUP_VERSION);
    expect(file.version).toBe(2);
    expect(typeof file.exportedAt).toBe('string');
  });

  it('counts what is actually in it, not what anyone claims', () => {
    expect(countPayload(payload())).toEqual({ amounts: 3 });
  });

  it('survives a money log whose amounts are missing rather than counting NaN', () => {
    expect(countPayload(payload({ money: { accounts: [] } })).amounts).toBe(0);
  });

  it('counts the open chat once and every past chat', () => {
    const aiChats = {
      chats: { Expenses: [{ id: 'm1' }, { id: 'm2' }] },
      archive: { Expenses: [{ id: 'c1' }, { id: 'c2' }] },
      proposals: {},
    };
    expect(countPayload(payload({ aiChats })).chats).toBe(3);
  });

  it('is pretty-printed, because a backup you cannot read is a promise', () => {
    const text = serializeBackup(payload());

    expect(text).toContain('\n  "format"');
    expect(text.endsWith('\n')).toBe(true);
  });

  it('carries no training and no tasks — a Momentum Workout reader refuses it, never empties', () => {
    const file = JSON.parse(serializeBackup(payload()));
    for (const key of ['exercises', 'routines', 'workouts', 'tasks']) {
      expect(file).not.toHaveProperty(key);
    }
  });
});

/* ------------------------------------------------------------------ */

describe('reading one back', () => {
  it('round-trips a payload unchanged', () => {
    const original = payload();
    const result = parseBackup(serializeBackup(original));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope.money).toEqual(original.money);
    expect(result.envelope.settings).toEqual(original.settings);
    expect(result.counts.amounts).toBe(3);
  });

  it('refuses text that is not JSON', () => {
    const result = parseBackup('{"format": "workout-tracker-backup", "mon');

    expect(result.ok).toBe(false);
    if (result.ok) return;
    // The usual cause is a half-copied paste, and the message says so.
    expect(result.error).toMatch(/JSON/);
  });

  it('refuses a file from a NEWER format rather than half-reading it', () => {
    // Written against BACKUP_VERSION rather than a literal: this assertion is
    // about the RULE.
    const text = serializeBackup(payload()).replace(
      `"version": ${BACKUP_VERSION}`,
      '"version": 99',
    );
    const result = parseBackup(text);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/newer version/);
  });

  it('refuses a JSON file that is simply something else', () => {
    expect(parseBackup('{"hello":"world"}').ok).toBe(false);
    expect(parseBackup('[1,2,3]').ok).toBe(false);
    expect(parseBackup('"a string"').ok).toBe(false);
  });

  it('says an empty file of ours is empty, and a file of training has no expenses', () => {
    const empty = parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 2 }));
    expect(empty.ok || empty.error).toMatch(/empty/);
    const training = parseBackup(
      JSON.stringify({ format: BACKUP_FORMAT, version: 2, exercises: [], workouts: [] }),
    );
    expect(training.ok || training.error).toBe('That file has no expenses in it.');
  });

  it('accepts a hand-edited file that lost its format field but kept the money', () => {
    const text = serializeBackup(payload()).replace(`"format": "${BACKUP_FORMAT}",`, '');
    const result = parseBackup(text);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts.amounts).toBe(3);
  });

  it('recounts rather than trusting the counts written in the file', () => {
    const text = serializeBackup(payload()).replace('"amounts": 3', '"amounts": 900');
    const result = parseBackup(text);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts.amounts).toBe(3);
  });
});

/* ------------------------------------------------------------------ */

describe('files from Momentum', () => {
  it('a combined 2.x backup gives up its money, settings and Expenses chats, nothing else', () => {
    const combined = {
      format: BACKUP_FORMAT,
      version: 2,
      exportedAt: '2026-11-03T09:00:00.000Z',
      settings: { currencyCode: 'USD', restSecondsBetweenSets: 90 },
      exercises: [{ id: 'ex_1' }],
      routines: [],
      workouts: [{ id: 'w', sets: [{}] }],
      tasks: { tasks: [{ id: 't' }], log: {} },
      money,
      aiChats: {
        chats: { Workout: [{ id: 'w1' }], Tasks: [], Expenses: [{ id: 'e1' }] },
        archive: { Workout: [{ id: 'old' }], Expenses: [] },
        proposals: { p1: {} },
      },
    };
    const result = parseBackup(JSON.stringify(combined));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { envelope, counts } = result;
    expect(envelope.money).toEqual(money);
    expect(envelope.settings).toEqual(combined.settings);
    expect(envelope).not.toHaveProperty('workouts');
    expect(envelope).not.toHaveProperty('tasks');
    expect(envelope.aiChats).toMatchObject({
      chats: { Expenses: [{ id: 'e1' }] },
      archive: { Expenses: [] },
    });
    expect((envelope.aiChats as { chats: object }).chats).not.toHaveProperty('Workout');
    // What the confirmation sheet says: the money and the one Expenses chat.
    expect(counts).toEqual({ amounts: 3, chats: 1 });
  });

  it('a 3.0.0 Expenses backup reads as it was written', () => {
    const file = {
      format: BACKUP_FORMAT,
      version: 2,
      exportedAt: '2026-11-03T09:00:00.000Z',
      counts: { amounts: 3, chats: 0 },
      settings: { currencyCode: 'AMD' },
      money,
      aiChats: { chats: { Expenses: [] }, archive: { Expenses: [] }, proposals: {} },
    };
    const result = parseBackup(JSON.stringify(file));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope.money).toEqual(money);
    expect(result.counts).toEqual({ amounts: 3, chats: 0 });
  });

  it('a Momentum Tasks backup has nothing for this app, and says so', () => {
    const file = { format: BACKUP_FORMAT, version: 2, settings: {}, tasks: { tasks: [], log: {} } };
    const result = parseBackup(JSON.stringify(file));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe('That file has no expenses in it.');
  });

  it('what this app writes is a file the 3.0.0 Expenses build reads: money present, v2', () => {
    const file = JSON.parse(serializeBackup(payload()));
    expect(file.version).toBe(2);
    expect(file.money).toEqual(money);
    expect(file.settings).toEqual({ currencyCode: 'AMD' });
  });
});

describe('describeCounts', () => {
  it('reads as a sentence a human would say, singulars included', () => {
    expect(describeCounts({ amounts: 1 })).toBe('1 amount');
    expect(describeCounts({ amounts: 412, chats: 3 })).toBe('412 amounts · 3 AI chats');
    expect(describeCounts({ amounts: 0, chats: 0 })).toBe('0 amounts');
  });
});
