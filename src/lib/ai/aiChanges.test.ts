import { describe, expect, it } from 'vitest';

import {
  describeChanges,
  readDay,
  validateChanges,
  type AiChange,
  type ChangeContext,
  type CurrentValues,
} from './aiChanges';

/**
 * The changes a chat can offer — budgets and new amounts — checked against the
 * store before a card is drawn. The model's output is untrusted: an id the
 * context never named, a negative, a day in the future, all go.
 */

const TODAY = '2026-10-15';
const CATEGORIES = [{ id: 'c_food', name: 'Food' }];

const CTX: ChangeContext = {
  categories: CATEGORIES,
  today: TODAY,
  moneyCategories: [
    { id: 'c_food', name: 'Food', direction: 'expense' },
    { id: 'c_salary', name: 'Salary', direction: 'income' },
  ],
  accounts: [
    { id: 'cash', name: 'Cash' },
    { id: 'card', name: 'Card' },
  ],
};

const expenses = (items: unknown[]) => validateChanges(items, CTX);

describe('budgets', () => {
  const budget = (item: Record<string, unknown>) => expenses([{ target: 'budget', ...item }])[0];

  it('a whole number on an expense category the context named', () => {
    expect(budget({ id: 'c_food', field: 'monthly', number: 299.6 })).toEqual({
      target: 'budget',
      id: 'c_food',
      field: 'monthly',
      value: 300,
    });
    expect(budget({ id: 'c_food', field: 'Budget', number: '150' })?.value).toBe(150);
    // Zero is "no budget" — a request too.
    expect(budget({ id: 'c_food', field: 'monthly', number: 0 })?.value).toBe(0);
  });

  it('refuses an income category (never in the context), a negative, a wrong field', () => {
    expect(budget({ id: 'c_salary', field: 'monthly', number: 300 })).toBeUndefined();
    expect(budget({ id: 'c_food', field: 'monthly', number: -1 })).toBeUndefined();
    expect(budget({ id: 'c_food', field: 'limit', number: 300 })).toBeUndefined();
    expect(budget({ id: 'c_food', field: 'monthly' })).toBeUndefined();
  });

  it('the same budget twice keeps the later one', () => {
    const out = expenses([
      { target: 'budget', id: 'c_food', field: 'monthly', number: 100 },
      { target: 'budget', id: 'c_food', field: 'monthly', number: 200 },
    ]);
    expect(out).toEqual([{ target: 'budget', id: 'c_food', field: 'monthly', value: 200 }]);
  });
});

describe('new amounts', () => {
  const amount = (item: Record<string, unknown>) =>
    expenses([{ target: 'amount', field: 'add', ...item }])[0];

  it('takes its direction from the category, today when no day is named', () => {
    expect(amount({ id: 'c_food', number: 1200.4, text: '  lunch  ' })).toEqual({
      target: 'amount',
      field: 'add',
      id: 'c_food',
      direction: 'expense',
      value: 1200,
      day: TODAY,
      note: 'lunch',
    });
    expect(amount({ id: 'c_salary', number: 5000 })).toMatchObject({ direction: 'income' });
  });

  it('files it under a named account, and only one the context knows', () => {
    expect(amount({ id: 'c_food', number: 10, account: 'card' })).toMatchObject({
      accountId: 'card',
    });
    expect(amount({ id: 'c_food', number: 10, account: 'vault' })).not.toHaveProperty('accountId');
  });

  it('refuses zero, a negative, an unknown category and a day still to come', () => {
    expect(amount({ id: 'c_food', number: 0 })).toBeUndefined();
    expect(amount({ id: 'c_food', number: -5 })).toBeUndefined();
    expect(amount({ id: 'c_gone', number: 5 })).toBeUndefined();
    expect(amount({ id: 'c_food', number: 5, day: '2026-10-16' })).toBeUndefined();
  });

  it('two identical lunches are still two lunches', () => {
    const lunch = { target: 'amount', field: 'add', id: 'c_food', number: 900 };
    expect(expenses([lunch, lunch])).toHaveLength(2);
  });

  it('drops junk and unknown targets', () => {
    expect(
      expenses([null, 'x', 3, { target: 'exercise', id: 'ex_bench', field: 'rest', number: 90 }]),
    ).toEqual([]);
  });
});

describe('a day the model named', () => {
  it('is today when absent, the date when real, nothing when not', () => {
    expect(readDay(undefined, TODAY)).toBe(TODAY);
    expect(readDay('2026-10-01', TODAY)).toBe('2026-10-01');
    expect(readDay('2026-10-01T10:00:00Z', TODAY)).toBe('2026-10-01');
    expect(readDay('2026-02-30', TODAY)).toBeNull();
    expect(readDay('yesterday', TODAY)).toBeNull();
    expect(readDay('2026-10-16', TODAY)).toBeNull();
  });
});

/* ------------------------------------------------------------------ */

const NOW: CurrentValues = {
  categories: [...CATEGORIES, { id: 'c_fun', name: 'Fun' }],
  budgets: { c_food: 400 },
  formatMoney: (value) => `$${value}`,
  moneyCategories: [
    { id: 'c_food', name: 'Food' },
    { id: 'c_salary', name: 'Salary' },
  ],
};
const rows = (changes: AiChange[]) => describeChanges(changes, NOW, 'en');

describe('what the card says', () => {
  it('budgets: a change, a first one, a removal', () => {
    const out = rows([
      { target: 'budget', id: 'c_food', field: 'monthly', value: 300 },
      { target: 'budget', id: 'c_fun', field: 'monthly', value: 50 },
      { target: 'budget', id: 'c_food', field: 'monthly', value: 0 },
    ]);
    expect(out.map(({ subject, from, to }) => [subject, from, to])).toEqual([
      ['Food', '$400', '$300'],
      ['Fun', '', '$50'],
      ['Food', '$400', 'None'],
    ]);
  });

  it('amounts: what, when and how much, from nothing', () => {
    const out = rows([
      {
        target: 'amount',
        field: 'add',
        id: 'c_food',
        direction: 'expense',
        value: 900,
        day: '2026-10-14',
        note: 'lunch',
      },
    ]);
    expect(out).toEqual([
      { subject: 'Food · lunch', label: 'New expense · 2026-10-14', from: '', to: '$900' },
    ]);
  });

  it('draws no row for something that is not there', () => {
    expect(rows([{ target: 'budget', id: 'c_nope', field: 'monthly', value: 10 }])).toEqual([]);
  });

  it('is translated', () => {
    const [row] = describeChanges(
      [{ target: 'budget', id: 'c_food', field: 'monthly', value: 300 }],
      NOW,
      'ru',
    );
    expect(row.label).not.toBe('Monthly budget');
    expect(row.subject).toBe('Food');
  });
});
