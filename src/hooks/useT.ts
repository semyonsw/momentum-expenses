/**
 * `const t = useT()` — the string, with its holes filled.
 *
 * Still a hook although the language no longer changes (3.1, `lib/i18n.ts`):
 * every screen already calls it, and a stable function from a hook is a free
 * way to keep that so. The returned function is module-level and therefore
 * stable across renders, so a memoised child handed `t` never re-renders for it.
 *
 * `useLanguage` answers `'en'` whatever the stored setting says — a 3.0.x blob
 * with `'ru'` in it must not bring a Russian month name back through a date
 * formatter that still takes a language.
 */

import {
  plural,
  t as translate,
  LANGUAGE,
  type Language,
  type PluralForms,
  type Vars,
} from '../lib/i18n';

export function useLanguage(): Language {
  return LANGUAGE;
}

export type Translate = (key: string, vars?: Vars) => string;

const T: Translate = (key, vars) => translate(key, LANGUAGE, vars);

export function useT(): Translate {
  return T;
}

const PLURAL = (n: number, forms: PluralForms) => plural(n, LANGUAGE, forms);

/** The counted-noun form: `1 day`, `3 days`. */
export function usePlural(): (n: number, forms: PluralForms) => string {
  return PLURAL;
}
