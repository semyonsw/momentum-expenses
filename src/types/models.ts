/**
 * The ids every record in the app is keyed by.
 *
 * The money's own shapes — accounts, categories, amounts, budgets, recurring
 * payments, goals — live with the logic that owns them (`lib/money.ts`,
 * `lib/budgets.ts`, `lib/recurring.ts`, `lib/goals.ts`), so a reader of a type
 * is one import away from the rules that keep it valid.
 */

export type ID = string;
