/**
 * What the assistant is allowed to know — built on the phone, from the money
 * store, and small: months of spent and income, categories per month, the
 * whole-month amounts named separately, the balances, the budgets, and every
 * amount with the NOTE the user wrote on it.
 *
 * ── NEVER THE WHOLE DATABASE, AND NEVER MORE THAN THE CAP ─────────────────
 *
 * The context is what a screen of this app already shows — totals per month,
 * per category, per account — plus a ledger of the amounts, and it stays under
 * `CONTEXT_CAP` characters by shedding the OLDEST ledger lines first.
 *
 * ── THE SAME RULES AS EVERY OTHER SCREEN ───────────────────────────────────
 *
 * A whole-month amount is in its month's totals and in no day's, and it is
 * listed by name so the model can say "rent" instead of inventing a spike on the
 * 1st. Balances are per subsection — the app never sums across accounts, so
 * neither does this — while spending is a sum, because what went out went out
 * whichever pocket it left.
 *
 * It returns the JSON string plus the facts the chat needs about it: how much
 * was read (for "Reading 6 months of amounts…").
 */

import { dayKey, parseDay } from '../days';
import type { Budget } from '../budgets';
import { totalsIn, type Amount, type MoneyAccount, type MoneyCategory } from '../money';
import type { Language } from '../i18n';
import type { ID } from '../../types/models';

/**
 * The size every context is held under, in characters of JSON.
 *
 * 400,000 — about 100,000 tokens, a tenth of the model's window. At 24,000 the
 * shedding loop was the normal path rather than the safety net: the chat saw
 * six months and only the amounts that had a note, and "what did I spend in
 * March?" had no answer because March had been thrown away before the question
 * was asked. Years of amounts are well under this, so it sends ALL of them for
 * any realistic log and still sheds oldest-first past that.
 */
export const CONTEXT_CAP = 400_000;

export const LANGUAGE_NAME: Record<Language, string> = { ru: 'Russian', en: 'English' };

export interface ExpensesContextInput {
  amounts: readonly Amount[];
  categories: readonly MoneyCategory[];
  accounts: readonly MoneyAccount[];
  /** The label exactly as the user typed it. */
  currency: string;
  /**
   * The log's scale (`lib/moneyUnits.ts`). 0 or absent: every figure is whole
   * units, and the context is exactly what it always was. 2: every figure is in
   * hundredths, and the context SAYS so rather than dividing — sums of integers
   * stay exact, and the model is told how to read them.
   */
  scale?: number;
  /** The monthly budgets (`lib/budgets.ts`), in the log's units. */
  budgets?: readonly Budget[];
  today: string;
  lang: Language;
  /** Defaults to every month from the first amount to this one, at least six. */
  months?: number;
  /** Overrides `CONTEXT_CAP` — for tests that exercise the shedding. */
  cap?: number;
}

export interface ExpensesContext {
  json: string;
  /** Months in the window with anything in them — "Reading 6 months of amounts…". */
  monthCount: number;
  /** Notes that made it into `json`. */
  noteCount: number;
  /** Amounts listed one by one in `json`. */
  amountCount: number;
  /** The ledger lines that carry a note, newest first. */
  notes: string[];
}

/** `YYYY-MM` of an amount — a whole-month amount's month, or its day's. */
function amountMonth(amount: Amount): string {
  return amount.when.kind === 'month'
    ? `${amount.when.year}-${String(amount.when.month + 1).padStart(2, '0')}`
    : amount.when.date.slice(0, 7);
}

/** Months from the first amount's to `today`'s, inclusive — at least six, at most 20 years. */
function moneyHistoryMonths(amounts: readonly Amount[], today: string): number {
  let earliest = today.slice(0, 7);
  for (const amount of amounts) {
    const month = amountMonth(amount);
    if (/^\d{4}-\d{2}$/.test(month) && month < earliest) earliest = month;
  }
  const [fy, fm] = earliest.split('-').map(Number);
  const [ty, tm] = today.slice(0, 7).split('-').map(Number);
  const span = (ty - fy) * 12 + (tm - fm) + 1;
  return Math.min(240, Math.max(6, Number.isFinite(span) ? span : 6));
}

/** `YYYY-MM-01` of the month `offset` months from the one `day` is in. */
function monthAnchor(day: string, offset: number): string {
  const date = parseDay(day) ?? new Date();
  const shifted = new Date(date.getFullYear(), date.getMonth() + offset, 1);
  return dayKey(shifted);
}

/** `{ valueUnit }` for a log kept in hundredths; nothing at all for whole units. */
function valueUnit(currency: string, scale: number | undefined): Record<string, string> {
  if (!scale || scale <= 0) return {};
  const unit = 10 ** scale;
  return {
    valueUnit: `every money figure is an integer count of 1/${unit} ${currency}: ${unit * 12 + 50} means ${(12.5).toFixed(scale)} ${currency}; divide by ${unit} before showing one`,
  };
}

export function buildExpensesContext(input: ExpensesContextInput): ExpensesContext {
  const { amounts, categories, accounts, currency, today, lang } = input;
  const cap = input.cap ?? CONTEXT_CAP;
  /* Every month there is money in, not the last six: "how much did the car cost
     me last year?" is a question about a year the model was never shown. */
  const months = input.months ?? moneyHistoryMonths(amounts, today);
  const names: Record<ID, string> = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const catName = (id: ID) => names[id] ?? 'Other';

  const anchors = Array.from({ length: months }, (_, i) => monthAnchor(today, i - (months - 1)));
  const overall: Record<string, number> = {};
  let monthCount = 0;

  const monthRows = anchors.map((anchor) => {
    const month = anchor.slice(0, 7);
    // Whole-month amounts are INSIDE these totals — `inInterval` puts them in
    // their month — and named again below, so neither is lost nor doubled.
    const totals = totalsIn(amounts, 'month', anchor);
    const byCategory: Record<string, number> = {};
    const incomeByCategory: Record<string, number> = {};
    const wholeMonth: string[] = [];
    for (const amount of amounts) {
      const inMonth =
        amount.when.kind === 'month'
          ? `${amount.when.year}-${String(amount.when.month + 1).padStart(2, '0')}` === month
          : amount.when.date.startsWith(month);
      if (!inMonth) continue;
      if (amount.when.kind === 'month') {
        wholeMonth.push(`${amount.direction} ${catName(amount.categoryId)} ${amount.value}`);
      }
      if (amount.direction !== 'expense') {
        const source = catName(amount.categoryId);
        incomeByCategory[source] = (incomeByCategory[source] ?? 0) + amount.value;
        continue;
      }
      const name = catName(amount.categoryId);
      byCategory[name] = (byCategory[name] ?? 0) + amount.value;
      overall[name] = (overall[name] ?? 0) + amount.value;
    }
    if (totals.expenses > 0 || totals.incomes > 0) monthCount += 1;
    const row: Record<string, unknown> = {
      month,
      spent: totals.expenses,
      income: totals.incomes,
      byCategory,
    };
    if (Object.keys(incomeByCategory).length) row.incomeByCategory = incomeByCategory;
    if (wholeMonth.length) row.wholeMonthAmounts = wholeMonth;
    return row;
  });

  const topCategories = Object.entries(overall)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, total]) => ({ name, total }));

  const balances = accounts.map((account) => {
    let balance = account.opening;
    for (const amount of amounts) {
      if (amount.accountId !== account.id) continue;
      balance += amount.direction === 'expense' ? -amount.value : amount.value;
    }
    const row: Record<string, unknown> = {
      account: account.name,
      balance,
      opening: account.opening,
    };
    if (account.archivedAt !== null) row.archived = true;
    return row;
  });

  /*
   * THE LEDGER — every amount in the window, one line each, newest first, with
   * the note the user wrote on it in full. A category says "Food 42,000"; the
   * notes say it was "dinner with Anna", "groceries for the week" — the
   * difference between "you spent a lot on food" and an answer that knows what
   * the money was for. It used to be only the amounts WITH a note, cut to 140
   * characters, so "what did I spend on the 12th?" had no answer for most days.
   * The OLDEST lines are shed first to stay under the cap. Future-dated amounts
   * are in: they are in the month totals too, and they are real plans.
   */
  const windowStart = anchors[0];
  const accountNames: Record<ID, string> = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const ledgerEntries = amounts
    .map((amount) => ({
      amount,
      when: amount.when.kind === 'month' ? amountMonth(amount) : amount.when.date,
    }))
    // A whole-month amount's key is `YYYY-MM`, which sorts before that month's days.
    .filter(({ when }) => when >= windowStart.slice(0, 7))
    .sort(
      (a, b) =>
        b.when.localeCompare(a.when) || b.amount.createdAt.localeCompare(a.amount.createdAt),
    )
    .map(({ amount, when }) => {
      const month = amount.when.kind === 'month' ? ' (whole month)' : '';
      const account = accountNames[amount.accountId];
      const where = accounts.length > 1 && account ? ` [${account}]` : '';
      const note = amount.note.trim().replace(/\s+/g, ' ');
      // A transfer half says so, so the model never reads cash withdrawn as income earned.
      const moved = amount.transferId ? ' (transfer)' : '';
      const line = `${when}${month} ${amount.direction}${moved} ${catName(amount.categoryId)} ${amount.value}${where}`;
      return { line: note ? `${line}: ${note}` : line, noted: note !== '' };
    });
  const ledger = ledgerEntries.map((entry) => entry.line);

  /* Expenses and incomes keep separate category lists — the model is told which
     is which, so it never files a salary under Food or suggests one. An expense
     category carries its id and its budget: a budget suggestion names the
     category by id, and "am I over budget on food?" needs the figure. */
  const live = categories.filter((c) => c.archivedAt === null);
  const budgetOf = new Map((input.budgets ?? []).map((b) => [b.categoryId, b.monthly]));
  const categoryLists = {
    expense: live
      .filter((c) => c.direction === 'expense')
      .map((c) => {
        const budget = budgetOf.get(c.id);
        return { id: c.id, name: c.name, ...(budget != null ? { monthlyBudget: budget } : {}) };
      }),
    // With ids now, so a logged salary can name its category the way an expense does.
    income: live.filter((c) => c.direction === 'income').map((c) => ({ id: c.id, name: c.name })),
  };
  // Ids too, so "paid by card" can file an amount under the right account.
  const accountList = accounts
    .filter((a) => a.archivedAt === null)
    .map((a) => ({ id: a.id, name: a.name }));

  const base = {
    today,
    language: LANGUAGE_NAME[lang],
    currency,
    ...valueUnit(currency, input.scale),
    note: 'whole-month amounts count towards their month, never towards a single day; balances are per account and never summed; expense and income categories are separate lists (categories.expense with each id and monthlyBudget when one is set, in the same units as every amount; categories.income with each id) and an amount is only ever in a category of its own direction; a "(transfer)" amount is one half of money moved between two accounts — an expense from one and an income into the other, same value, same day; amounts lists every amount, newest first, as "date direction category value [account]: note" — the note, when present, is what the user wrote on it',
    categories: categoryLists,
    ...(accountList.length > 1 ? { accounts: accountList } : {}),
    months: monthRows,
    topCategories,
    balances,
  };
  let ledgerLimit = ledger.length;
  const render = () =>
    JSON.stringify(ledgerLimit > 0 ? { ...base, amounts: ledger.slice(0, ledgerLimit) } : base);
  let json = render();
  while (json.length > cap && ledgerLimit > 0) {
    ledgerLimit = ledgerLimit > 20 ? Math.floor(ledgerLimit * 0.8) : ledgerLimit - 1;
    json = render();
  }
  const sent = ledgerEntries.slice(0, ledgerLimit);
  const notes = sent.filter((entry) => entry.noted).map((entry) => entry.line);
  return { json, monthCount, noteCount: notes.length, amountCount: ledgerLimit, notes };
}
