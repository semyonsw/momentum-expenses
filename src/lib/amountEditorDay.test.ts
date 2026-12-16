import { describe, expect, it } from 'vitest';

import { amountEditorDayLabel } from './amountEditorDay';

describe('amountEditorDayLabel', () => {
  const today = '2026-12-16';
  it('today and yesterday by name', () => {
    expect(amountEditorDayLabel('2026-12-16', today)).toBe('Today');
    expect(amountEditorDayLabel('2026-12-15', today)).toBe('Yesterday');
  });
  it('another day this year is short', () => {
    expect(amountEditorDayLabel('2026-12-02', today)).toBe('2 Dec');
    expect(amountEditorDayLabel('2026-12-17', today)).toBe('17 Dec');
  });
  it('another year says the year', () => {
    expect(amountEditorDayLabel('2025-12-12', today)).toBe('12 Dec 2025');
  });
  it('yesterday across New Year', () => {
    expect(amountEditorDayLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });
});
