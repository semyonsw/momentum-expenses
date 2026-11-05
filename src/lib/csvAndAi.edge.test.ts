import { describe, expect, it } from 'vitest';

import { BOM, amountsToCsv, csvDocument, csvField, csvMoney } from './csv';
import { validateBlocks } from './ai/aiSchema';
import type { Amount } from './money';

/**
 * Two readers that are not the app: a spreadsheet opening the CSV, and the app
 * reading what a model sent back. Both are pinned at the inputs that break
 * naive code — a field that is nothing but a quote, a cents figure under one
 * unit, a reply that is half a JSON document.
 */

/** RFC 4180, read back — the inverse the export has to satisfy. */
function parseCsv(text: string): string[][] {
  const body = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r' && body[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else field += c;
  }
  return rows;
}

const amount = (over: Partial<Amount> = {}): Amount => ({
  id: 'a',
  categoryId: 'food',
  accountId: 'cash',
  direction: 'expense',
  value: 1,
  when: { kind: 'day', date: '2026-10-05' },
  note: '',
  createdAt: '2026-10-05T10:00:00.000Z',
  ...over,
});

describe('CSV quoting survives a round trip', () => {
  const nasty = [
    '',
    '"',
    '""',
    ',',
    'a,b',
    'say "hi"',
    'line\nbreak',
    'cr\rlf\r\n',
    ' leading space',
    'Еда, напитки',
    '🍕,"🍺"',
  ];

  it('every awkward field reads back as itself', () => {
    const doc = csvDocument(
      ['x'],
      nasty.map((value) => [value]),
    );
    expect(
      parseCsv(doc)
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(nasty);
  });

  it('only fields that need it are quoted', () => {
    expect(csvField('plain text')).toBe('plain text');
    expect(csvField('"')).toBe('""""');
    expect(csvField('')).toBe('');
  });

  it('a note with commas, quotes and newlines keeps every other column in place', () => {
    const csv = amountsToCsv({
      amounts: [amount({ note: 'a, "b"\nc' })],
      accounts: [
        { id: 'cash', name: 'Cash, wallet', glyph: '', order: 0, opening: 0, archivedAt: null },
      ],
      categories: [
        {
          id: 'food',
          name: 'Food "out"',
          glyph: '',
          direction: 'expense',
          order: 0,
          archivedAt: null,
        },
      ],
      scale: 2,
      currency: 'USD',
    });
    const [header, row] = parseCsv(csv);
    expect(header).toHaveLength(8);
    expect(row).toEqual([
      '2026-10-05',
      'Cash, wallet',
      'expense',
      'Food "out"',
      '-0.01',
      'USD',
      'a, "b"\nc',
      'false',
    ]);
  });
});

describe('csvMoney at its edges', () => {
  it('a figure under one unit keeps its leading zero and its sign', () => {
    expect(csvMoney(-1, 2)).toBe('-0.01');
    expect(csvMoney(5, 2)).toBe('0.05');
    expect(csvMoney(-99, 2)).toBe('-0.99');
  });

  it('zero is never negative', () => {
    expect(csvMoney(-0, 0)).toBe('0');
    expect(csvMoney(-0.3, 2)).toBe('0.00');
  });

  it('the largest typable figure is written in full, never in exponent form', () => {
    expect(csvMoney(999_999_999_999, 0)).toBe('999999999999');
    expect(csvMoney(-999_999_999_999, 2)).toBe('-9999999999.99');
  });
});

describe('AI output that is not what was asked for', () => {
  it('nothing usable is an empty list, never a throw', () => {
    for (const raw of [
      null,
      undefined,
      0,
      true,
      '',
      '   ',
      {},
      [],
      { blocks: null },
      { blocks: {} },
    ]) {
      expect(validateBlocks(raw)).toEqual([]);
    }
  });

  it('a list serialised into a string is unpacked; a broken one is read as prose', () => {
    expect(validateBlocks({ blocks: '[{"type":"text","text":"hi"}]' })).toEqual([
      { type: 'text', text: 'hi' },
    ]);
    expect(validateBlocks({ blocks: '[{"type":"text"' })).toEqual([
      { type: 'text', text: '[{"type":"text"' },
    ]);
  });

  it('non-finite and negative bars are dropped, numeric strings kept', () => {
    const [block] = validateBlocks({
      blocks: [
        {
          type: 'summary',
          title: 'Spend',
          bars: [
            { label: 'a', value: 'NaN' },
            { label: 'b', value: 'Infinity' },
            { label: 'c', value: -5 },
            { label: 'd', value: '12.5' },
            { label: 'e', value: null },
            { label: '', value: 3 },
          ],
        },
      ],
    });
    expect(block).toEqual({ type: 'summary', title: 'Spend', bars: [{ label: 'd', value: 12.5 }] });
  });

  it('a summary of nothing drawable falls back to its prose, or to nothing', () => {
    expect(validateBlocks([{ type: 'summary', title: 'Empty', stats: [] }])).toEqual([]);
    expect(validateBlocks([{ type: 'summary', stats: [{}], text: 'fallback' }])).toEqual([
      { type: 'text', text: 'fallback' },
    ]);
  });

  it('only one changes card per reply; a second one keeps its reason as text', () => {
    const changes = { items: [{ target: 'budget', field: 'monthly', number: 5 }], why: 'because' };
    const out = validateBlocks([
      { type: 'changes_proposal', changes },
      { type: 'changes_proposal', changes: { ...changes, why: 'again' } },
    ]);
    expect(out.map((block) => block.type)).toEqual(['changes_proposal', 'text']);
    expect(out[1]).toEqual({ type: 'text', text: 'again' });
  });

  it('a changes card with no usable items is not a card', () => {
    expect(
      validateBlocks([{ type: 'changes_proposal', changes: { items: [1, 'x', null] } }]),
    ).toEqual([]);
    expect(validateBlocks([{ type: 'changes_proposal', changes: 'set food to 5' }])).toEqual([]);
  });

  it('caps a flood of blocks and an overlong paragraph', () => {
    const many = validateBlocks(Array.from({ length: 50 }, (_, i) => `line ${i}`));
    expect(many).toHaveLength(8);
    const [long] = validateBlocks(['x'.repeat(5000)]);
    expect(long.type === 'text' && long.text.length).toBe(1200);
  });
});
