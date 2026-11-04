/**
 * `useAiPrompts()` — the suggested questions, in the language in force.
 *
 * A hook because two places draw the same list — the card under the section's
 * hero and the chat itself — and a chip that said one thing on one screen and
 * another on the next would be two answers to one question. The decision is
 * `lib/ai/aiPrompts.ts`; this is the subscription.
 */

import { useMemo } from 'react';

import { parseDay } from '../lib/days';
import { suggestedPrompts, type SuggestedPrompt } from '../lib/ai/aiPrompts';
import { useLanguage } from './useT';
import { useToday } from './useToday';

export function useAiPrompts(): SuggestedPrompt[] {
  const lang = useLanguage();
  // The month name in "Where did {month} go?" moves at midnight on the 1st.
  const today = useToday();
  return useMemo(() => suggestedPrompts({}, lang, parseDay(today) ?? new Date()), [lang, today]);
}
