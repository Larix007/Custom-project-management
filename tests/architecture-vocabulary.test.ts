// The engine holds no noun of a pack (architecture § 4, § 5.4, decision 16):
// every sentence of src/domain, src/application and src/ui is neutral, takes
// its nouns from the labels of the entities, and the exact wording of an
// application a pack ports lives in that pack. Checked on the string literals
// (comments left out) of every engine file against a forbidden vocabulary.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../src/{domain,application,ui}/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Words of the Tracker (its entities, its imports, its documents, its gates) no engine sentence may hold. */
const FORBIDDEN: readonly RegExp[] = [
  /\bPN Levels?\b/i, /\bactivit(y|ies)\b/i, /\bactivités?\b/i, /\bWATS\b/, /\bECE\b/, /\beSync\b/i, /\bTQE\b/, /\bPPAP\b/, /\beCAR\b/,
  /\bRSG\b/, /\bGWT\b/, /\bVSM\b/, /\bForecasted Cost\b/i, /\bClosing Activity\b/i, /\bActivity Types?\b/i, /\bPhase Templates?\b/i,
  /\bMilestone Templates?\b/i, /\bGate [A-E]\b/, /\bPart Numbers?\b/i, /\bP\/N\b/, /\bTransition Request\b/i, /\bSubstantiation\b/i, /\btracker\b/i,
];

/** Generic phrases that hold a forbidden word in another sense: the log of what the application did. */
const ALLOWED: readonly RegExp[] = [/\bactivity log\b/gi, /\bjournal d[’']activité\b/gi];

/** The string literals of a source ('…', "…", `…`) with the line they start on; comments are skipped. */
export function literals(code: string): { line: number; text: string }[] {
  const found: { line: number; text: string }[] = [];
  let line = 1;
  for (let i = 0; i < code.length;) {
    const char = code[i]!;
    if (char === '\n') { line += 1; i += 1; continue; }
    if (char === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i += 1; continue; }
    if (char === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end < 0 ? code.length : end + 2;
      line += code.slice(i, stop).split('\n').length - 1;
      i = stop;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      const start = line;
      let text = '';
      let j = i + 1;
      while (j < code.length && code[j] !== char) {
        if (code[j] === '\\') { text += code[j + 1] ?? ''; j += 2; continue; }
        if (code[j] === '\n') line += 1;
        text += code[j];
        j += 1;
      }
      found.push({ line: start, text });
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return found;
}

describe('architecture: the engine names nothing of a pack', () => {
  it('reads the engine sources', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(500);
    expect(literals("const a = 'one'; // 'not this'\n/* 'nor this' */ const b = `two\nlines`;")).toEqual([{ line: 1, text: 'one' }, { line: 2, text: 'two\nlines' }]);
  });

  it('keeps the vocabulary of the Tracker out of every sentence of src/domain, src/application and src/ui', () => {
    const faults: string[] = [];
    for (const [path, code] of Object.entries(SOURCES)) {
      for (const { line, text } of literals(code)) {
        if (text.startsWith('../') || text.startsWith('./')) continue; // an import path
        let cleared = text;
        for (const phrase of ALLOWED) cleared = cleared.replace(phrase, '');
        const word = FORBIDDEN.map((rule) => rule.exec(cleared)?.[0]).find((hit) => hit !== undefined);
        if (word !== undefined) faults.push(`${path.replace('../', '')}:${line}: "${word}" in "${text.slice(0, 80).replace(/\s+/g, ' ')}"`);
      }
    }
    expect(faults).toEqual([]);
  });
});
