/**
 * How one answer of the AI coach is laid out (3.1) — decided here, drawn in
 * `components/AiBlocks.tsx`.
 *
 * ── ONE CARD PER ANSWER, THE SUGGESTION BESIDE IT ──────────────────────────
 *
 * 3.0 drew every block on its own: a `GEMINI` kicker over a paragraph, then a
 * separate glass card for the numbers. The mockup reads as one answer — the
 * sentence and its breakdown in a single card — with a suggested change in a
 * second, lit card under it, because the change is the one thing in the thread
 * that asks for a tap. So consecutive text and summary blocks are one group, and
 * a changes block always stands alone. Order is kept exactly: a changes block
 * between two paragraphs splits them, rather than being moved to the end.
 *
 * ── BARS ARE A SHARE OF THE TALLEST ────────────────────────────────────────
 *
 * The mini breakdown bars are horizontal now (a name, a value, a 4 dp bar), and
 * each is its value over the largest one — so the top category fills its track
 * and the rest compare against it. Negative or non-finite values draw empty:
 * the model writes these numbers, and a bar is not the place to argue with it.
 */

import type { ChatBlock, ChangesChatBlock } from '../state/aiStore';

export type AnswerGroup =
  | { kind: 'answer'; blocks: Exclude<ChatBlock, ChangesChatBlock>[] }
  | { kind: 'changes'; block: ChangesChatBlock; index: number };

export function groupAnswerBlocks(blocks: readonly ChatBlock[]): AnswerGroup[] {
  const out: AnswerGroup[] = [];
  blocks.forEach((block, index) => {
    if (block.type === 'changes') {
      out.push({ kind: 'changes', block, index });
      return;
    }
    const last = out[out.length - 1];
    if (last && last.kind === 'answer') last.blocks.push(block);
    else out.push({ kind: 'answer', blocks: [block] });
  });
  return out;
}

/** Each value as a fraction 0–1 of the largest; the index of that largest, or -1. */
export function barFractions(values: readonly number[]): { fractions: number[]; top: number } {
  const clean = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const peak = Math.max(0, ...clean);
  if (peak === 0) return { fractions: clean.map(() => 0), top: -1 };
  return { fractions: clean.map((v) => v / peak), top: clean.indexOf(peak) };
}

/** `187 400` → `187k`: a bar's value has room for a few characters. */
export function compactValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1000)}k`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `${sign}${Math.round(abs * 10) / 10}`;
}
