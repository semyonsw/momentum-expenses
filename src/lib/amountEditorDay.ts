/**
 * The keypad's `Day` chip says the day in as few words as are still exact:
 * `Today`, `Yesterday`, `12 Dec` — and `12 Dec 2025` once the year is not this
 * one, because a December 12th filed a year off is the one mistake the short
 * form would hide. The chip sits in a row with `Category` and `Account` on a
 * 360 dp phone, so `Today, 16 December 2026` (3.0's stepper label) no longer fits.
 */

import { monthNames, parseDay, shiftDay } from './days';
import { t, type Language } from './i18n';

export function amountEditorDayLabel(day: string, today: string, lang: Language = 'en'): string {
  if (day === today) return t('Today', lang);
  if (day === shiftDay(today, -1)) return t('Yesterday', lang);
  const date = parseDay(day);
  if (!date) return day;
  const short = `${date.getDate()} ${(monthNames(lang)[date.getMonth()] ?? '').slice(0, 3)}`;
  const now = parseDay(today);
  return now && now.getFullYear() === date.getFullYear() ? short : `${short} ${date.getFullYear()}`;
}
