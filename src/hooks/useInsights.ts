/**
 * The insights (X2), read off the store — one place for the screen and the
 * door at the foot of the history, so the count on the door is the number of
 * cards the screen then shows. The arithmetic is all `lib/insights.ts`.
 */

import { useMemo } from 'react';

import { insights, type Insight } from '../lib/insights';
import { useMoney } from '../state/moneyStore';
import { useToday } from './useToday';

export function useInsights(): Insight[] {
  const today = useToday();
  const amounts = useMoney((s) => s.amounts);
  return useMemo(() => insights({ today, amounts }), [amounts, today]);
}
