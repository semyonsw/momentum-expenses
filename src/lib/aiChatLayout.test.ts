import { describe, expect, it } from 'vitest';

import type { ChatBlock } from '../state/aiStore';
import { barFractions, compactValue, groupAnswerBlocks } from './aiChatLayout';

const text = (t: string): ChatBlock => ({ type: 'text', text: t });
const summary: ChatBlock = {
  type: 'summary',
  title: 'November',
  bars: [{ label: 'Food', value: 1 }],
};
const changes: ChatBlock = { type: 'changes', changes: [], rows: [], why: '', status: 'pending' };

describe('AI chat layout (3.1)', () => {
  it('puts a sentence and its breakdown in one card, and a suggestion in its own', () => {
    const groups = groupAnswerBlocks([text('a'), summary, changes]);
    expect(groups.map((g) => g.kind)).toEqual(['answer', 'changes']);
    expect(groups[0]).toMatchObject({ kind: 'answer', blocks: [text('a'), summary] });
    expect(groups[1]).toMatchObject({ kind: 'changes', index: 2 });
  });

  it('keeps the order: a suggestion between two paragraphs splits them', () => {
    const groups = groupAnswerBlocks([text('a'), changes, text('b')]);
    expect(groups.map((g) => g.kind)).toEqual(['answer', 'changes', 'answer']);
    expect(groupAnswerBlocks([])).toEqual([]);
  });

  it('scales bars to the largest and marks it', () => {
    expect(barFractions([22800, 14100, 11400])).toEqual({
      fractions: [1, 14100 / 22800, 11400 / 22800],
      top: 0,
    });
    expect(barFractions([0.2, 0.4]).top).toBe(1);
    // Nothing to compare: every bar empty, none lit.
    expect(barFractions([0, -3, Number.NaN])).toEqual({ fractions: [0, 0, 0], top: -1 });
  });

  it('writes bar values short', () => {
    expect(compactValue(187400)).toBe('187k');
    expect(compactValue(1500)).toBe('1.5k');
    expect(compactValue(2000)).toBe('2k');
    expect(compactValue(0.25)).toBe('0.3');
    expect(compactValue(-12000)).toBe('-12k');
  });
});
