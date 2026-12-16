import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { APP_GUIDE_RULES, appGuide } from './appGuide';
import { systemPrompt } from './aiPrompts';

/**
 * The app guide is only worth sending if it is TRUE. Every label it quotes must
 * still be a string somewhere in the app's source: rename or remove a button and
 * this names the guide line that now describes something that is not there.
 */

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) && name !== 'appGuide.ts' ? [path] : [];
  });
}

const SOURCE = sources(join(__dirname, '..', '..'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

/** A quoted label worth checking: no placeholders, ellipses or invented numbers. */
function checkable(label: string): boolean {
  return (
    label.length >= 3 &&
    !/[<>…]/.test(label) &&
    !/\b[NM]\b/.test(label) &&
    !/m:ss|mm:ss/.test(label)
  );
}

describe('the app guide', () => {
  const quoted = (guide: string) =>
    [...guide.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]).filter(checkable);

  it('quotes a real number of labels', () => {
    expect(quoted(appGuide()).length).toBeGreaterThan(30);
  });

  it('quotes only labels that still exist in the source', () => {
    const missing = [...new Set(quoted(appGuide()))].filter((label) => !SOURCE.includes(label));
    expect(missing).toEqual([]);
  });

  it('goes with the chat, after the money’s own rules', () => {
    const prompt = systemPrompt('en');
    expect(prompt).toContain(APP_GUIDE_RULES);
    expect(prompt.endsWith(appGuide())).toBe(true);
  });

  it('describes this app and no other', () => {
    const guide = appGuide();
    expect(guide).toContain('### Finance screen');
    expect(guide).not.toMatch(/routine|workout|### Tasks screen|Daily tasks settings/i);
    expect(guide).not.toMatch(/\bHome\b/);
    expect(guide).toContain('Three items: "Finance"');
  });

  it('lists only what the assistant can change', () => {
    expect(guide()).not.toMatch(/tick|training loop|body weight/);
    expect(guide()).toContain('log an amount');
  });

  it('offers the spreadsheet export', () => {
    expect(appGuide()).toContain('CSV');
  });
});

function guide(): string {
  return appGuide();
}
