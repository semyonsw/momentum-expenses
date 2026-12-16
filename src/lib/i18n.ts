/**
 * One language. The English sentence is the string, and `t()` hands it back.
 *
 *   t('Add expense', 'en')                 →  'Add expense'
 *   t('{done} of {total} done', 'en', …)   →  '6 of 8 done'
 *
 * ── WHY THIS FILE STILL EXISTS AFTER RUSSIAN WENT ──────────────────────────
 *
 * 3.1 dropped Russian: the redesign's copy is short plain English, written
 * against the mockups, and a second catalogue of ~1,400 sentences would have
 * had to be rewritten string by string to follow it — for a language the one
 * person using this app had stopped switching to. The catalogue, the РУ / EN
 * toggle and the first-launch language question went with it.
 *
 * The `t()` call sites did NOT go, on purpose. Four hundred screens' worth of
 * `t('…')` and `useT()` are still the one place every visible string passes
 * through, which is what lets a test grep them (`redesignG.vocabulary.test.ts`)
 * and what keeps `{name}` interpolation one decision instead of four hundred
 * template literals. Rejected: inlining every string and deleting the module
 * (a 400-file diff under five screen rewrites, for no change on screen).
 *
 * ── AND `Language` IS ONE VALUE ────────────────────────────────────────────
 *
 * The type is `'en'` and nothing else, so no formatter can be asked for Russian
 * by accident. The `lang` parameters threaded through `lib/` stay for the same
 * reason the `t()` calls do. The persisted `settings` blob from 3.0.x carries
 * `language: 'ru'` on most phones, and backups carry it too: `usableLanguage`
 * reads that — or anything — as `'en'`, so an old blob hydrates cleanly. It is
 * not an error and not a migration; it simply means English.
 *
 * Everything here is pure: no store, no React.
 */

export type Language = 'en';

/** The one language this build speaks. */
export const LANGUAGE: Language = 'en';

/**
 * Whatever a settings blob or a backup says, the app speaks English. Total, so a
 * 3.0.x blob with `'ru'` — or anything else — hydrates without a complaint.
 */
export function usableLanguage(_value: unknown): Language {
  return LANGUAGE;
}

export interface PluralForms {
  one: string;
  /** Read by nothing now; kept so the call sites written for Russian compile. */
  few?: string;
  many: string;
}

/** `one` at exactly 1 (and −1), `many` otherwise. The language is ignored. */
export function plural(n: number, _lang: Language, forms: PluralForms): string {
  return Math.abs(n) === 1 ? forms.one : forms.many;
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole,
  );
}

/**
 * The one read path: the string itself, with its `{holes}` filled.
 *
 * A hole with no value survives as itself rather than as `undefined` — a
 * sentence with a visible `{total}` in it is a bug somebody reports; one with
 * `undefined` in it reads as data.
 */
export function t(key: string, _lang?: Language, vars?: Vars): string {
  return fill(key, vars);
}

/**
 * A word in a namespace — `term('muscle', 'Back')`. The namespace told two
 * Russian words for one English string apart; in English the word is the word.
 */
export function term(_namespace: string, word: string, _lang?: Language): string {
  return word;
}
