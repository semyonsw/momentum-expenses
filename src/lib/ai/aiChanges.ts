/**
 * Changes the assistant may suggest — a category's budget, an amount written
 * down — checked, described, and handed to `state/aiActions.ts` to apply.
 *
 *   model's items ──validateChanges──► AiChange[] ──describeChanges──► the card
 *                                          └──────── Apply (aiActions) ──► the money
 *
 * ── WHY A CARD AND NOT PROSE ───────────────────────────────────────────────
 *
 * Asked "set my food budget to 60 000" or "I spent 1 200 on lunch", a model
 * that could only reply in prose would leave the user to find the field. So it
 * writes one card listing each change as `from → to`, and Apply writes them
 * all, with one Undo.
 *
 * ── THE CONTRACT ───────────────────────────────────────────────────────────
 *
 * Nothing is written without a tap. Every id must be one the context named (an
 * unknown one is dropped, never guessed at); a negative budget, an amount of
 * nothing and a day in the future are dropped rather than forced. The card is
 * drawn from what SURVIVED, so it never shows a change Apply would not make.
 *
 * Pure, like everything in `lib/`: the stores are read by the caller and passed
 * in, and the writes happen in `state/aiActions.ts`.
 */

import { t, type Language } from '../i18n';
import type { ID } from '../../types/models';

/* ------------------------------------------------------------------ */
/* The changes                                                         */
/* ------------------------------------------------------------------ */

/**
 * One change, already checked. `value` is in the log's own units — a budget of
 * 0 removes it.
 */
export type AiChange =
  | { target: 'budget'; id: ID; field: 'monthly'; value: number }
  /** A new amount, in the log's own units, on a day. */
  | {
      target: 'amount';
      field: 'add';
      /** The category; its direction is the amount's. */
      id: ID;
      direction: 'expense' | 'income';
      value: number;
      day: string;
      note: string;
      /** Absent = the first live account, as the editor opens on. */
      accountId?: ID;
    };

/** What the validator needs to know about the store. */
export interface ChangeContext {
  /** EXPENSE categories only — a budget on income means nothing. */
  categories: readonly { id: ID; name: string }[];
  /** Today, `YYYY-MM-DD` — what a missing `day` means, and the latest one allowed. */
  today?: string;
  /** Every live money category, both directions — what an amount may be filed under. */
  moneyCategories?: readonly { id: ID; name: string; direction: 'expense' | 'income' }[];
  /** Live accounts, in the editor's order. */
  accounts?: readonly { id: ID; name: string }[];
}

/* ------------------------------------------------------------------ */
/* Reading the model's items                                           */
/* ------------------------------------------------------------------ */

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);

function num(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function str(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed === '' ? null : trimmed.slice(0, max);
}

/** "Monthly Budget", "monthly-budget" → `monthly_budget`. */
function fieldKey(value: unknown): string {
  return typeof value === 'string'
    ? value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
    : '';
}

/**
 * A day the model named, or today when it named none — null for a malformed date
 * or one after today. Nothing is logged into the future: an amount not spent yet
 * has not happened.
 */
export function readDay(value: unknown, today: string): string | null {
  if (value == null || value === '') return today;
  if (typeof value !== 'string') return null;
  const day = value.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return day > today ? null : day;
}

/** A note on an amount, as the editor holds it. */
const NOTE_MAX = 120;

function validateBudgetItem(item: Rec, ctx: ChangeContext): AiChange | null {
  if (fieldKey(item.field) !== 'monthly' && fieldKey(item.field) !== 'budget') return null;
  const id = typeof item.id === 'string' ? item.id.trim() : '';
  if (!ctx.categories.some((c) => c.id === id)) return null;
  const n = num(item.number);
  if (n == null || n < 0) return null;
  return { target: 'budget', id, field: 'monthly', value: Math.round(n) };
}

function validateAmountItem(item: Rec, ctx: ChangeContext): AiChange | null {
  if (!['add', 'log', 'new'].includes(fieldKey(item.field)) || !ctx.today) return null;
  const id = typeof item.id === 'string' ? item.id.trim() : '';
  const category = ctx.moneyCategories?.find((c) => c.id === id);
  if (!category) return null;
  const n = num(item.number);
  if (n == null || n <= 0) return null;
  const day = readDay(item.day, ctx.today);
  if (!day) return null;
  const accountId = typeof item.account === 'string' ? item.account.trim() : '';
  const account = ctx.accounts?.find((a) => a.id === accountId);
  return {
    target: 'amount',
    field: 'add',
    id,
    direction: category.direction,
    value: Math.round(n),
    day,
    note: str(item.text, NOTE_MAX) ?? '',
    ...(account ? { accountId: account.id } : {}),
  };
}

/**
 * The changes worth offering out of what the model wrote. Unknown targets and
 * unknown ids are dropped — see the file header. The same budget changed twice
 * in one card keeps the later one, which is what the model settled on; every
 * amount is its own row, because two identical lunches are still two lunches.
 */
export function validateChanges(items: readonly unknown[], ctx: ChangeContext): AiChange[] {
  const out = new Map<string, AiChange>();
  let amounts = 0;
  for (const raw of items) {
    if (!isRec(raw)) continue;
    const target = fieldKey(raw.target);
    let change: AiChange | null = null;
    if (target === 'budget') {
      change = validateBudgetItem(raw, ctx);
    } else if (target === 'amount' || target === 'expense' || target === 'income') {
      change = validateAmountItem(raw, ctx);
    }
    if (!change) continue;
    const key = change.target === 'amount' ? `amount:${(amounts += 1)}` : `budget:${change.id}`;
    out.delete(key);
    out.set(key, change);
  }
  return [...out.values()];
}

/* ------------------------------------------------------------------ */
/* What the card says                                                   */
/* ------------------------------------------------------------------ */

/** The values in force now, for each change's `from`. */
export interface CurrentValues {
  categories: readonly { id: ID; name: string }[];
  /** Budgets in the log's units, by category. */
  budgets: Readonly<Record<ID, number>>;
  /** How a money figure is printed — the caller knows the currency and scale. */
  formatMoney: (value: number) => string;
  /** Both directions' categories, for an amount's row. Absent: amount rows are skipped. */
  moneyCategories?: readonly { id: ID; name: string }[];
  /** A day as the card prints it — `27 Oct`. Absent: the ISO date. */
  formatDay?: (day: string) => string;
}

/** One line of the card: `Food · Monthly budget  50 000 → 60 000`. */
export interface ChangeRow {
  subject: string;
  label: string;
  /** Empty when there was nothing before (a first budget, a new amount). */
  from: string;
  to: string;
}

/**
 * The card's rows, computed when the reply is filed and STORED with it: once
 * applied, the store holds the new values, and a `from` recomputed then would
 * read `60 000 → 60 000`.
 */
export function describeChanges(
  changes: readonly AiChange[],
  now: CurrentValues,
  lang: Language,
): ChangeRow[] {
  const categories = new Map(now.categories.map((c) => [c.id, c.name]));
  const tr = (key: string) => t(key, lang);
  const dayText = (day: string) => (now.formatDay ? now.formatDay(day) : day);
  const rows: ChangeRow[] = [];
  for (const change of changes) {
    if (change.target === 'budget') {
      const name = categories.get(change.id);
      if (!name) continue;
      const before = now.budgets[change.id];
      rows.push({
        subject: name,
        label: tr('Monthly budget'),
        from: before != null ? now.formatMoney(before) : '',
        to: change.value > 0 ? now.formatMoney(change.value) : tr('None'),
      });
      continue;
    }
    const name = now.moneyCategories?.find((c) => c.id === change.id)?.name;
    if (!name) continue;
    rows.push({
      subject: change.note ? `${name} · ${change.note}` : name,
      label: `${change.direction === 'income' ? tr('New income') : tr('New expense')} · ${dayText(change.day)}`,
      from: '',
      to: now.formatMoney(change.value),
    });
  }
  return rows;
}
