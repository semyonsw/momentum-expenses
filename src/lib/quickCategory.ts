/**
 * WHICH CATEGORY THE FINANCE SECTION'S ROUND + OPENS THE KEYPAD ON.
 *
 * A category tile knows its own category; the floating action has none under
 * it, so it guesses. The guess that is right most often is the thing bought
 * every day — food — matched by name in either language the app speaks
 * (`food`, `еда`, `продукты`), because categories are the user's own rows and
 * carry no kind to match on.
 *
 * No match falls back to the first live category rather than to nothing: an
 * editor that opens on SOME category is one Save from done, and one that opens
 * on none makes the first tap a correction. Null only when there are no
 * categories at all, which the editor already handles.
 *
 * Pure, so the fallback order is pinned by a test rather than by a phone.
 */

import {
  categoriesFor,
  dayInWindow,
  type Direction,
  type Interval,
  type MoneyAccount,
  type MoneyCategory,
} from './money';

const FOOD = /food|еда|продукт/i;

export function quickCategoryId(
  categories: readonly { id: string; name: string; archivedAt: string | null }[],
): string | null {
  const live = categories.filter((category) => category.archivedAt === null);
  return (live.find((category) => FOOD.test(category.name)) ?? live[0])?.id ?? null;
}

/**
 * WHERE THE NAV BAR'S `Add` OPENS THE KEYPAD (3.1).
 *
 * The round + used to float over the Finance screen and read that screen's own
 * state when pressed. It moved into the nav bar, which belongs to the shell and
 * is on screen from Settings too — so the same answer has to be computable from
 * what the SHELL holds: the money window (`MoneyWindow`, lifted there for the ⟲)
 * and the store. This is that answer, and it is the old one exactly:
 *
 *   account    the window's account if it is still live, else the first live one,
 *              else the first at all (the same fallback the Finance screen draws)
 *   direction  the window's
 *   category   `quickCategoryId` over that direction's pickable categories
 *   day        `dayInWindow` — the day the window MEANS, not simply today
 *
 * Null only on a store with no account at all, which the store does not allow.
 */
export interface QuickAddTarget {
  categoryId: string | null;
  accountId: string;
  direction: Direction;
  day: string;
}

export function quickAddTarget(
  window: { accountId: string | null; interval: Interval; anchor: string; direction: Direction },
  accounts: readonly MoneyAccount[],
  categories: readonly MoneyCategory[],
  today: string,
): QuickAddTarget | null {
  const live = accounts.filter((row) => row.archivedAt === null);
  const account = live.find((row) => row.id === window.accountId) ?? live[0] ?? accounts[0];
  if (!account) return null;
  return {
    categoryId: quickCategoryId(categoriesFor(categories, window.direction, { pickable: true })),
    accountId: account.id,
    direction: window.direction,
    day: dayInWindow(window.interval, window.anchor, today),
  };
}
