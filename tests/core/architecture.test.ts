// The dependency rules of the architecture (§ 3, § 8 bis C), checked on the
// imports of every file of the core: dependencies go inward only.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../src/core/**/*.ts', { query: '?raw', import: 'default', eager: true });

interface SourceFile {
  /** Path under src/core: "store/undo.ts". */
  path: string;
  /** Folder under src/core, "" for a file at its root. */
  folder: string;
  text: string;
  /** Folders of src/core this file imports from; "<outside>" for anything else that is relative. */
  imports: { spec: string; folder: string }[];
}

function resolve(fromPath: string, spec: string): string {
  const parts = fromPath.split('/').slice(0, -1);
  for (const segment of spec.split('/')) {
    if (segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return '<outside>';
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

const FILES: SourceFile[] = Object.entries(SOURCES).map(([key, text]) => {
  const path = key.replace(/^.*\/src\/core\//, '');
  const folder = path.includes('/') ? path.split('/')[0]! : '';
  const imports = Array.from(text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+'([^']+)'/g), (match) => {
    const spec = match[1]!;
    if (!spec.startsWith('.')) return { spec, folder: '<package>' };
    const target = resolve(path, spec);
    return { spec, folder: target === '<outside>' ? target : target.includes('/') ? target.split('/')[0]! : '' };
  });
  return { path, folder, text, imports };
});

/** What each folder of the core may import, besides itself. "" is a file at the root of the core (i18n). */
const ALLOWED: Record<string, string[]> = {
  model: [],
  util: ['model'],
  lists: ['model', 'util'],
  store: ['model', 'util'],
  storage: ['model', 'util'],
  commands: ['model', 'util'],
  '': ['model', 'util'],
  config: ['model', 'util', 'lists', 'store', 'storage', ''],
  // Generic record gestures (entry reading, validation, list gestures): a domain like the others (§ 3).
  records: ['model', 'util', 'lists', 'store'],
};

describe('architecture of the core', () => {
  it('sees the sources', () => {
    expect(FILES.length).toBeGreaterThan(30);
    expect(FILES.map((f) => f.path)).toContain('store/store.ts');
    expect(FILES.find((f) => f.path === 'store/store.ts')!.imports.map((i) => i.folder)).toContain('model');
  });

  it('keeps the dependencies inward: each folder imports only what it is allowed to', () => {
    const violations: string[] = [];
    for (const file of FILES) {
      const allowed = ALLOWED[file.folder];
      if (!allowed) {
        violations.push(`${file.path}: the folder '${file.folder}' has no dependency rule`);
        continue;
      }
      for (const imported of file.imports) {
        if (imported.folder === '<package>') continue;
        if (imported.folder !== file.folder && !allowed.includes(imported.folder)) {
          violations.push(`${file.path} imports ${imported.spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('never reaches outside the core (no interface, no pack) and uses no library', () => {
    const reached = FILES.flatMap((file) => file.imports
      .filter((imported) => imported.folder === '<outside>' || imported.folder === '<package>')
      .map((imported) => `${file.path} imports ${imported.spec}`));
    expect(reached).toEqual([]);
  });

  it('has no access to the DOM nor to the network: everything runs under Node', () => {
    const forbidden = /\b(document|window|navigator|localStorage|sessionStorage|fetch|XMLHttpRequest|WebSocket|alert|location)\s*[.(]/;
    const found: string[] = [];
    for (const file of FILES) {
      const code = file.text
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, "''");
      const match = forbidden.exec(code);
      if (match) found.push(`${file.path}: ${match[0]}`);
    }
    expect(found).toEqual([]);
  });

  it('keeps the files small', () => {
    const long = FILES.map((file) => ({ path: file.path, lines: file.text.split('\n').length }))
      .filter((file) => file.lines > 450);
    expect(long).toEqual([]);
  });

  it('cites inventory ids that are well formed', () => {
    const ids = new Set<string>();
    for (const file of FILES) for (const match of file.text.matchAll(/\b[RFC]-[A-Z]{3}-\d+\b/g)) ids.add(match[0]);
    expect(ids.size).toBeGreaterThan(30);
    for (const id of ids) expect(id).toMatch(/^[RFC]-(DAT|SCH|APP|CFG|VAR|BUD|GAT|AGD|UI|IMP|EXP|RPT|DOC|TPL|ADM)-\d{2,3}$/);
  });
});
