import { describe, expect, it } from 'vitest';

import {
  balanceOf,
  balanceOfAccount,
  formatMoney,
  formatValue,
  inInterval,
  openingFor,
  parseBalanceInput,
  shiftAnchor,
  totalsIn,
  transferPair,
  type Amount,
  type MoneyAccount,
} from './money';
import { entryToMinor, majorToMinor, minorToEntry, typedToMinor } from './moneyUnits';

/**
 * The money arithmetic at its edges: what a figure looks like when it rounds to
 * nothing, when it is larger than anybody earns, and when the window it is read
 * through crosses a month or a year. Every case here is one a real log reaches —
 * a cents log rounding a half, a balance one unit below zero, rent on the 31st.
 */

function amount(over: Partial<Amount> = {}): Amount {
  return {
    id: 'a',
    categoryId: 'food',
    accountId: 'cash',
    direction: 'expense',
    value: 100,
    when: { kind: 'day', date: '2026-10-05' },
    note: '',
    createdAt: '2026-10-05T10:00:00.000Z',
    ...over,
  };
}

const cash: MoneyAccount = {
  id: 'cash',
  name: 'Cash',
  glyph: '💵',
  order: 0,
  opening: 0,
  archivedAt: null,
};

describe('formatValue at its edges', () => {
  it('never shows a minus on a figure that rounds to zero', () => {
    // A stray fraction (an average, a hand-edited backup) once read `-0 AMD`.
    expect(formatValue(-0.4)).toBe('0');
    expect(formatValue(-0)).toBe('0');
    expect(formatValue(-0.4, 2)).toBe('0');
    expect(formatMoney(-0.2, 'AMD')).toBe('0 AMD');
  });

  it('keeps the minus on anything that is really below zero', () => {
    expect(formatValue(-1)).toBe('-1');
    expect(formatValue(-0.6)).toBe('-1');
    expect(formatValue(-1, 2)).toBe('-0.01');
    expect(formatValue(-99, 2)).toBe('-0.99');
  });

  it('rounds half away from zero symmetrically', () => {
    expect(formatValue(2.5)).toBe('3');
    expect(formatValue(-2.5)).toBe('-3');
  });

  it('pads cents below ten and leaves a whole cents figure without a point', () => {
    expect(formatValue(1, 2)).toBe('0.01');
    expect(formatValue(10, 2)).toBe('0.10');
    expect(formatValue(100, 2)).toBe('1');
    expect(formatValue(0, 2)).toBe('0');
  });

  it('groups the largest figure the keypad can type', () => {
    expect(formatValue(999_999_999_999)).toBe('999,999,999,999');
    expect(formatValue(999_999_999_999, 2)).toBe('9,999,999,999.99');
    expect(formatMoney(-999_999_999_999, 'USD', 2)).toBe('-9,999,999,999.99 USD');
  });
});

describe('integer sums stay exact', () => {
  it('a cents log never meets 0.1 + 0.2', () => {
    const amounts = [
      amount({ id: '1', value: 10 }),
      amount({ id: '2', value: 20 }),
      amount({ id: '3', direction: 'income', value: 30 }),
    ];
    expect(balanceOf(amounts)).toBe(0);
    expect(formatValue(balanceOf(amounts), 2)).toBe('0');
  });

  it('a thousand 0.29s are exactly 290.00', () => {
    const amounts = Array.from({ length: 1000 }, (_, i) =>
      amount({ id: String(i), direction: 'income', value: entryToMinor('0.29', 2) }),
    );
    expect(balanceOf(amounts)).toBe(29_000);
    expect(formatValue(balanceOf(amounts), 2)).toBe('290');
  });

  it('huge balances add without losing a unit', () => {
    const big = 999_999_999_999;
    const amounts = [
      amount({ id: '1', direction: 'income', value: big }),
      amount({ id: '2', direction: 'income', value: big }),
      amount({ id: '3', value: 1 }),
    ];
    expect(balanceOf(amounts)).toBe(big * 2 - 1);
    expect(Number.isSafeInteger(balanceOf(amounts))).toBe(true);
  });

  it('an empty log is a zero balance and zero totals', () => {
    expect(balanceOf([])).toBe(0);
    expect(totalsIn([], 'all', '2026-10-05')).toEqual({ expenses: 0, incomes: 0 });
  });

  it('an account that opens below zero stays below zero', () => {
    const owed = { ...cash, opening: -5000 };
    expect(balanceOfAccount(owed, [amount({ value: 100 })])).toBe(-5100);
    expect(openingFor(owed, [amount({ value: 100 })], 0)).toBe(100);
  });

  it('openingFor rounds a typed fraction and leaves the logged amounts alone', () => {
    const amounts = [amount({ value: 300 }), amount({ id: 'b', direction: 'income', value: 1000 })];
    expect(openingFor(cash, amounts, 1000.4)).toBe(300);
    expect(balanceOfAccount({ ...cash, opening: 300 }, amounts)).toBe(1000);
  });
});

describe('transferPair refuses what moves nothing', () => {
  const ids = { transferId: 't', outId: 'o', inId: 'i' };
  const draft = { fromAccountId: 'cash', toAccountId: 'online', value: 100, date: '2026-10-05' };

  it('refuses zero, a fraction that rounds to zero, NaN and Infinity', () => {
    expect(transferPair({ ...draft, value: 0 }, ids, '')).toBeNull();
    expect(transferPair({ ...draft, value: 0.4 }, ids, '')).toBeNull();
    expect(transferPair({ ...draft, value: Number.NaN }, ids, '')).toBeNull();
    expect(transferPair({ ...draft, value: Infinity }, ids, '')).toBeNull();
  });

  it('a negative transfer is the same transfer, positive', () => {
    const pair = transferPair({ ...draft, value: -250 }, ids, '');
    expect(pair?.map((half) => half.value)).toEqual([250, 250]);
    expect(pair && balanceOf(pair)).toBe(0);
  });
});

describe('parseBalanceInput', () => {
  it('reads a pasted figure with thousands separators', () => {
    expect(parseBalanceInput('40,000').value).toBe(40000);
    expect(parseBalanceInput('40 000').value).toBe(40000);
    expect(parseBalanceInput('-40 000,00').value).toBe(-40000);
  });

  it('a bare minus or nothing at all is zero, not NaN', () => {
    expect(Number.isNaN(parseBalanceInput('').value)).toBe(false);
    expect(Number.isNaN(parseBalanceInput('-').value)).toBe(false);
    expect(parseBalanceInput('').value + 0).toBe(0);
  });

  it('caps the digits at the keypad’s twelve', () => {
    expect(parseBalanceInput('12345678901234567').digits).toBe('123456789012');
  });
});

describe('typed figures and the keypad agree on cents', () => {
  it('round-trips minor units through the keypad entry', () => {
    for (const value of [0, 1, 5, 10, 99, 100, 101, 1250, 1205, 123456789]) {
      expect(entryToMinor(minorToEntry(value, 2), 2)).toBe(value);
      expect(entryToMinor(minorToEntry(value, 0), 0)).toBe(value);
    }
  });

  it('majorToMinor rounds a float the way a cashier would', () => {
    expect(majorToMinor(0.29, 2)).toBe(29);
    expect(majorToMinor(1250, 0)).toBe(1250);
    expect(majorToMinor(19.99, 2)).toBe(1999);
  });

  it('typedToMinor refuses junk instead of guessing', () => {
    expect(typedToMinor('-5', 0)).toBeNull();
    expect(typedToMinor('1e5', 0)).toBeNull();
    expect(typedToMinor('.', 2)).toBeNull();
    expect(typedToMinor('12.5', 2)).toBe(1250);
    expect(typedToMinor('1 234,5', 2)).toBe(123450);
    expect(typedToMinor('0', 0)).toBe(0);
  });
});

describe('windows across seams', () => {
  it('a week that straddles New Year holds both sides', () => {
    // Mon 29 Dec 2025 – Sun 4 Jan 2026.
    const old = amount({ when: { kind: 'day', date: '2025-12-29' } });
    const fresh = amount({ when: { kind: 'day', date: '2026-01-04' } });
    const after = amount({ when: { kind: 'day', date: '2026-01-05' } });
    expect(inInterval(old, 'week', '2026-01-01')).toBe(true);
    expect(inInterval(fresh, 'week', '2026-01-01')).toBe(true);
    expect(inInterval(after, 'week', '2026-01-01')).toBe(false);
    // …but the year is the calendar year.
    expect(inInterval(old, 'year', '2026-01-01')).toBe(false);
  });

  it('a whole-month amount counts for its month and year, never a day or week', () => {
    const rent = amount({ when: { kind: 'month', year: 2026, month: 11 } });
    expect(inInterval(rent, 'month', '2026-12-31')).toBe(true);
    expect(inInterval(rent, 'month', '2027-01-01')).toBe(false);
    expect(inInterval(rent, 'year', '2026-01-01')).toBe(true);
    expect(inInterval(rent, 'day', '2026-12-01')).toBe(false);
    expect(inInterval(rent, 'week', '2026-12-01')).toBe(false);
  });

  it('stepping months off the 31st and years off 29 February never skips one', () => {
    expect(shiftAnchor('month', '2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftAnchor('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftAnchor('month', '2026-12-15', 1)).toBe('2027-01-01');
    expect(shiftAnchor('month', '2026-01-15', -1)).toBe('2025-12-01');
    expect(shiftAnchor('year', '2028-02-29', 1)).toBe('2029-02-01');
    expect(shiftAnchor('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftAnchor('week', '2026-12-28', 1)).toBe('2027-01-04');
  });

  it('a malformed date is in no window but the whole log', () => {
    const bad = amount({ when: { kind: 'day', date: '2026-02-30' } });
    expect(inInterval(bad, 'month', '2026-02-01')).toBe(false);
    expect(inInterval(bad, 'all', '2026-02-01')).toBe(true);
  });
});
