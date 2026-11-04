import { describe, expect, it } from 'vitest';

import { logFacts, type LogsInput } from './achievements';
import { shiftDay } from './days';
import { translatedKeys } from './i18n';
import type { Amount } from './money';
import {
  describeNextLevel,
  levelOf,
  levelProgress,
  levelStart,
  totalXp,
  xpBreakdown,
  XP_WEIGHTS,
} from './xp';

/**
 * XP (E2): deterministic, never negative, and a curve whose boundaries sit
 * exactly where `levelStart` says.
 */

const TODAY = '2026-10-09';
const EMPTY: LogsInput = { today: TODAY, amounts: [] };

let seq = 0;
const amount = (day: string, over: Partial<Amount> = {}): Amount => {
  seq += 1;
  return {
    id: `a${seq}`,
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value: 1000,
    when: { kind: 'day', date: day },
    note: '',
    createdAt: `${day}T10:00:00.000Z`,
    ...over,
  };
};

describe('the weights table', () => {
  it('is all positive, and every label is in Russian too', () => {
    const keys = new Set(translatedKeys());
    for (const w of XP_WEIGHTS) {
      expect(w.xp).toBeGreaterThan(0);
      expect(keys.has(w.label), w.label).toBe(true);
    }
  });
});

describe('XP from the log', () => {
  it('is 0 on an empty phone', () => {
    expect(totalXp(logFacts(EMPTY))).toBe(0);
  });

  it('a recorded amount is +3, and a transfer half is not a record', () => {
    const amounts = [
      amount('2026-10-01'),
      amount('2026-10-01', { categoryId: 'transfer_out', transferId: 't1' }),
    ];
    expect(totalXp(logFacts({ ...EMPTY, amounts }))).toBe(3);
    expect(xpBreakdown(logFacts({ ...EMPTY, amounts }))).toEqual([
      { source: 'amounts', label: 'Record an amount', each: 3, count: 1, xp: 3 },
    ]);
  });

  it('is deterministic: the same log, the same XP, whatever the order', () => {
    const list = Array.from({ length: 30 }, (_, i) => amount(shiftDay('2026-09-01', i)));
    const a = totalXp(logFacts({ ...EMPTY, amounts: list }));
    const b = totalXp(logFacts({ ...EMPTY, amounts: [...list].reverse() }));
    expect(a).toBe(b);
    expect(a).toBe(90);
  });

  it('does not go down with time: a later today changes nothing', () => {
    const input = { ...EMPTY, amounts: [amount('2026-10-01')] };
    expect(totalXp(logFacts({ ...input, today: '2027-06-01' }))).toBe(totalXp(logFacts(input)));
  });

  it('an amount dated after today counts for nothing yet', () => {
    expect(totalXp(logFacts({ ...EMPTY, amounts: [amount('2026-10-20')] }))).toBe(0);
  });
});

describe('the level curve', () => {
  it('starts every level at 50·L·(L−1)', () => {
    expect([1, 2, 3, 4, 5, 8].map(levelStart)).toEqual([0, 100, 300, 600, 1000, 2800]);
  });

  it('boundaries: one XP short is the level below, exactly on it is the level', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(99)).toBe(1);
    expect(levelOf(100)).toBe(2);
    expect(levelOf(299)).toBe(2);
    expect(levelOf(300)).toBe(3);
    for (let level = 2; level <= 200; level += 1) {
      expect(levelOf(levelStart(level) - 1)).toBe(level - 1);
      expect(levelOf(levelStart(level))).toBe(level);
    }
  });

  it('never goes below level 1, whatever it is handed', () => {
    expect(levelOf(-500)).toBe(1);
    expect(levelOf(NaN)).toBe(1);
  });

  it('progress: a full bar is the next level, never this one', () => {
    const p = levelProgress(1920);
    expect(p).toMatchObject({ level: 6, from: 1500, to: 2100 });
    expect(p.fraction).toBeCloseTo(0.7);
    expect(levelProgress(2100)).toMatchObject({ level: 7, fraction: 0 });
    expect(levelProgress(2099).fraction).toBeLessThan(1);
  });

  it('says what it is counting toward', () => {
    expect(describeNextLevel(levelProgress(1920), 'en')).toBe('of 2,100 XP to level 7');
    expect(describeNextLevel(levelProgress(1920), 'ru')).toContain('7');
  });
});
