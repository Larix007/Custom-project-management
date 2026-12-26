// § 8 bis D, R-SMX-81 — a pack may put in its wording a value the text of the engine does not show ("Every stage is
// shown on the {sheet}."): every place of the source that asks for that text must then give the value, or the user
// reads the name of the placeholder.
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from '../../src/application/i18n/i18n';
import { GENERIC_PACK } from '../../src/packs/generic';
import { trackerPack } from '../../src/packs/tracker';
import { ENGINE_TEXTS } from '../../src/ui/shell/engine-texts';

const SOURCES = import.meta.glob('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)/g)].map((match) => match[1]!);

/** The arguments given after a key, up to the bracket that closes the call. */
function argumentsAfter(source: string, from: number): string {
  let depth = 1;
  let end = from;
  while (depth > 0 && end < source.length) {
    if (source[end] === '(') depth += 1;
    if (source[end] === ')') depth -= 1;
    end += 1;
  }
  return source.slice(from, end - 1);
}

describe('the values a pack puts in its wording', () => {
  const sources = Object.entries(SOURCES).map(([path, text]) => ({ path: path.replace('../../src/', ''), text }));
  const engine: Record<string, string> = { ...DICTIONARIES.en, ...ENGINE_TEXTS.en };

  it('are given by every direct call that asks for the text (R-SMX-81)', () => {
    const missing: string[] = [];
    let calls = 0;
    for (const pack of [trackerPack, GENERIC_PACK]) {
      for (const [key, text] of Object.entries(pack.labels ?? {})) {
        const known = holes(`${engine[key] ?? ''} ${engine[`${key}_other`] ?? ''}`);
        const added = holes(text).filter((hole) => !known.includes(hole));
        if (added.length === 0) continue;
        const call = new RegExp(`\\bt\\('${key.replace(/\./g, '\\.')}'`, 'g');
        for (const { path, text: source } of sources) {
          for (const match of source.matchAll(call)) {
            calls += 1;
            const given = argumentsAfter(source, match.index + match[0].length);
            // Values handed over as a whole (a variable, a spread) are not read here.
            if (/^\s*,\s*\w+\s*,?\s*$/.test(given) || given.includes('...')) continue;
            missing.push(...added.filter((hole) => !new RegExp(`\\b${hole}\\b`).test(given)).map((hole) => `${path}: ${key} without {${hole}}`));
          }
        }
      }
    }
    expect(calls).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
