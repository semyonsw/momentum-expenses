import { describe, expect, it } from 'vitest';

import { aiCardShown } from './aiEntry';

describe('the assistant card', () => {
  it('shows on a phone that never closed it and never chatted', () => {
    expect(aiCardShown(undefined, false)).toBe(true);
    expect(aiCardShown([], false)).toBe(true);
  });

  it('goes after the ✕', () => {
    expect(aiCardShown(['Expenses'], false)).toBe(false);
  });

  it('goes after the first chat', () => {
    expect(aiCardShown(undefined, true)).toBe(false);
  });
});
