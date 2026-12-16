import { describe, expect, it } from 'vitest';

import { plural, t, term, usableLanguage } from './i18n';

/**
 * English only since 3.1. What is left to hold is FAILURE behaviour: a string
 * comes back as itself, a placeholder without a value survives as itself rather
 * than as `undefined`, and a 3.0.x `'ru'` — still in old blobs and backups —
 * reads as English instead of as an error.
 */

describe('looking a string up', () => {
  it('returns the string itself', () => {
    expect(t('Add expense', 'en')).toBe('Add expense');
    expect(t('Add expense')).toBe('Add expense');
  });

  it('returns the word itself for a namespaced term', () => {
    expect(term('muscle', 'Back', 'en')).toBe('Back');
  });
});

describe('filling the holes', () => {
  it('substitutes by name', () => {
    expect(t('{done} of {total} done', 'en', { done: 6, total: 8 })).toBe('6 of 8 done');
  });

  it('leaves a placeholder alone rather than printing undefined', () => {
    expect(t('{done} of {total} done', 'en', { done: 6 })).toBe('6 of {total} done');
  });
});

describe('plurals', () => {
  it('reads one at exactly ±1 and many otherwise, in any language', () => {
    const forms = { one: 'day', few: 'unused', many: 'days' };
    expect(plural(1, 'en', forms)).toBe('day');
    expect(plural(-1, 'en', forms)).toBe('day');
    expect(plural(0, 'en', forms)).toBe('days');
    // Russian's paucal form is carried by old call sites and read by nothing.
    expect(plural(3, 'en', forms)).toBe('days');
    expect(plural(21, 'en', forms)).toBe('days');
  });
});

describe('the stored setting', () => {
  it('reads every value, the 3.0.x Russian included, as English', () => {
    expect(usableLanguage('ru')).toBe('en');
    expect(usableLanguage('en')).toBe('en');
    expect(usableLanguage('fr')).toBe('en');
    expect(usableLanguage(undefined)).toBe('en');
    expect(usableLanguage(7)).toBe('en');
  });
});
