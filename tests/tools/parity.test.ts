// parity:ignore-file - the ids below are fixtures, not citations of the inventory.
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyMarks, findCitations, idKey, mergeMatrix, parseCsv, parseInventory, parseMatrix,
  applySet, expandIds, runCheck, runExtract, runMark, runSet, splitTableRow, toCsv, type CodeCitation, type MatrixRow,
} from '../../tools/parity.mjs';
import { createProject, putFile, readFile, removeProject } from './tmp-project.mjs';

const row = (id: string, over: Partial<MatrixRow> = {}): MatrixRow => ({
  id, kind: id[0] ?? '', area: id.slice(2, 5), title: 't', status: 'à faire', module: '', test: '', note: '', ...over,
});
const cite = (key: string, file: string, isTest: boolean): CodeCitation => ({ key, written: key, line: 1, file, isTest });

const INVENTORY = [
  '## 2. Fonctionnalités',
  '### F-DAT-01 — Ouvrir, "fermer" le classeur',
  'Texte qui cite R-DAT-02 sans le définir.',
  '### R-DAT-02 — Dates, en numéro de série',
  '### 4.1 Relations',
  '| ID | Élément | Type |',
  '|---|---|---|',
  '| C-DAT-03 | `Tracker_Mode` a \\| b | bool |',
  '### R-DAT-04 sans tiret ni titre',
].join('\n');

describe('parseInventory', () => {
  it('reads F and R headings and C table rows, in order', () => {
    const { entries } = parseInventory(INVENTORY, '02.md');
    expect(entries.map((e) => [e.id, e.kind, e.area, e.title])).toEqual([
      ['F-DAT-01', 'F', 'DAT', 'Ouvrir, "fermer" le classeur'],
      ['R-DAT-02', 'R', 'DAT', 'Dates, en numéro de série'],
      ['C-DAT-03', 'C', 'DAT', '`Tracker_Mode` a | b'],
    ]);
  });

  it('reports a line that looks like an entry but fits no format', () => {
    const { unparsed } = parseInventory(INVENTORY, '02.md');
    expect(unparsed).toEqual([{ file: '02.md', line: 9, text: '### R-DAT-04 sans tiret ni titre' }]);
  });

  it('keeps an escaped pipe inside a table cell', () => {
    expect(splitTableRow('| a \\| b | c |')).toEqual(['a | b', 'c']);
  });
});

describe('CSV', () => {
  it('quotes commas, quotes, line breaks and outer spaces, and reads them back', () => {
    const rows = [row('F-DAT-01', { title: 'a, "b"', note: 'line 1\nline 2', module: ' padded ' })];
    const text = toCsv(rows);
    expect(text.split('\n')[1]).toBe('F-DAT-01,F,DAT,"a, ""b""",à faire," padded ",,"line 1');
    expect(parseMatrix(text)).toEqual(rows);
  });

  it('accepts a BOM, CR LF line ends and a missing final line break', () => {
    expect(parseCsv('\uFEFFid,title\r\nA,"x\r\ny"\r\nB,z')).toEqual([['id', 'title'], ['A', 'x\r\ny'], ['B', 'z']]);
  });

  it('finds columns by header name whatever their order', () => {
    expect(parseMatrix('status,id\nfait,R-DAT-02\n')[0]).toMatchObject({ id: 'R-DAT-02', status: 'fait', title: '' });
  });
});

describe('mergeMatrix', () => {
  const entries = parseInventory(INVENTORY).entries;

  it('gives a new id the default status', () => {
    const { rows, added } = mergeMatrix(entries, []);
    expect(added).toEqual(['F-DAT-01', 'R-DAT-02', 'C-DAT-03']);
    expect(rows.every((r) => r.status === 'à faire' && r.module === '' && r.note === '')).toBe(true);
  });

  it('keeps status, module, test and note of an existing row and refreshes its title', () => {
    const old = row('R-DAT-02', { title: 'old', status: 'remplacé', module: 'm.ts', test: 't.ts', note: 'n' });
    const { rows, added } = mergeMatrix(entries, [old]);
    expect(rows[1]).toEqual({ ...old, title: 'Dates, en numéro de série' });
    expect(added).toEqual(['F-DAT-01', 'C-DAT-03']);
  });

  it('reports a vanished id and keeps its row', () => {
    const gone = row('R-DAT-99', { status: 'fait' });
    const { rows, vanished } = mergeMatrix(entries, [gone]);
    expect(vanished).toEqual(['R-DAT-99']);
    expect(rows.at(-1)).toEqual(gone);
  });

  it('reports an id defined twice and keeps the first definition', () => {
    const twice = [...entries, { ...entries[0]!, title: 'again' }];
    const { rows, duplicates } = mergeMatrix(twice, []);
    expect(duplicates.map((d) => d.id)).toEqual(['F-DAT-01']);
    expect(rows.filter((r) => r.id === 'F-DAT-01').map((r) => r.title)).toEqual(['Ouvrir, "fermer" le classeur']);
  });
});

describe('findCitations', () => {
  it('finds ids with their line and expands a range', () => {
    const found = findCitations('// R-DAT-04, C-APP-54\n/* R-APP-13..15 */');
    expect(found.map((c) => `${c.line}:${c.key}`)).toEqual(['1:R-DAT-4', '1:C-APP-54', '2:R-APP-13', '2:R-APP-14', '2:R-APP-15']);
  });

  it('treats padded and unpadded numbers as the same id', () => {
    expect(idKey('R-DAT-04')).toBe(idKey('R-DAT-4'));
  });

  it('ignores look-alikes embedded in a longer token', () => {
    expect(findCitations('PR-ABC-12 X-R-DAT-04 R-DAT-04b r-dat-04 R-DA-04')).toEqual([]);
  });
});

describe('applyMarks', () => {
  it('marks an id cited in src and in a test as done, with both file lists', () => {
    const rows = [row('R-DAT-04')];
    const changes = applyMarks(rows, [
      cite('R-DAT-4', 'src/domain/b.ts', false), cite('R-DAT-4', 'src/domain/a.ts', false),
      cite('R-DAT-4', 'src/domain/a.ts', false), cite('R-DAT-4', 'tests/domain/a.test.ts', true),
    ]);
    expect(rows[0]).toMatchObject({ status: 'fait', module: 'src/domain/a.ts ; src/domain/b.ts', test: 'tests/domain/a.test.ts', note: '' });
    expect(changes.done).toEqual(['R-DAT-04']);
  });

  it('marks an id cited only in src as partial, "sans test"', () => {
    const rows = [row('R-DAT-04')];
    applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false)]);
    expect(rows[0]).toMatchObject({ status: 'partiel', module: 'src/a.ts', test: '', note: 'sans test' });
  });

  it('promotes an automatic "partiel" once a test cites the id, and clears the note', () => {
    const rows = [row('R-DAT-04', { status: 'partiel', note: 'sans test' })];
    applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false), cite('R-DAT-4', 'tests/a.test.ts', true)]);
    expect(rows[0]).toMatchObject({ status: 'fait', note: '' });
  });

  it.each(['remplacé', 'sans objet', 'amélioré'])('never changes the manual status "%s"', (status) => {
    const rows = [row('R-DAT-04', { status, note: 'decided by hand' })];
    const changes = applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false)]);
    expect(rows[0]).toMatchObject({ status, note: 'decided by hand', module: 'src/a.ts' });
    expect(changes.keptManual).toEqual(['R-DAT-04']);
  });

  it('keeps a "partiel" that carries a hand-written note', () => {
    const rows = [row('R-DAT-04', { status: 'partiel', note: 'export missing' })];
    applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false), cite('R-DAT-4', 'tests/a.test.ts', true)]);
    expect(rows[0]).toMatchObject({ status: 'partiel', note: 'export missing', test: 'tests/a.test.ts' });
  });

  it('does not downgrade a "fait" whose test citation disappeared, but reports it', () => {
    const rows = [row('R-DAT-04', { status: 'fait', test: 'tests/a.test.ts' })];
    const changes = applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false)]);
    expect(rows[0]?.status).toBe('fait');
    expect(changes.doneWithoutTest).toEqual(['R-DAT-04']);
  });

  it('leaves an id that nothing cites untouched', () => {
    const rows = [row('R-DAT-05', { status: 'sans objet', note: 'n' })];
    applyMarks(rows, [cite('R-DAT-4', 'src/a.ts', false)]);
    expect(rows[0]).toEqual(row('R-DAT-05', { status: 'sans objet', note: 'n' }));
  });
});

describe('modes on a project folder', () => {
  let root = '';
  const MATRIX = 'docs/parite/matrice.csv';
  const put = (file: string, text: string): void => putFile(root, file, text);
  const matrix = (): MatrixRow[] => parseMatrix(readFile(root, MATRIX));
  const project = (): string[] => {
    root = createProject();
    put('docs/tracker-v2/inventaire/02-data.md', INVENTORY);
    put('src/domain/dates.ts', '// R-DAT-02\nexport const x = 1; // C-DAT-03\n');
    put('tests/domain/dates.test.ts', "it('R-DAT-02 serial dates', () => {});\n");
    return [];
  };
  afterEach(() => removeProject(root));

  it('extract writes the matrix and a second run keeps manual edits', () => {
    const out = project();
    expect(runExtract(root, (l) => out.push(l))).toBe(0);
    expect(matrix().map((r) => r.id)).toEqual(['F-DAT-01', 'R-DAT-02', 'C-DAT-03']);
    expect(out.join('\n')).toContain('02-data.md:9');

    const edited = matrix();
    edited[0]!.status = 'remplacé';
    edited[0]!.note = 'voir remplacements.md';
    put(MATRIX, toCsv(edited));
    put('docs/tracker-v2/inventaire/02-data.md', INVENTORY.replace('### R-DAT-02 — Dates', '### R-DAT-07 — Dates'));
    const second: string[] = [];
    runExtract(root, (l) => second.push(l));
    expect(matrix()[0]).toMatchObject({ status: 'remplacé', note: 'voir remplacements.md' });
    expect(matrix().map((r) => r.id)).toEqual(['F-DAT-01', 'R-DAT-07', 'C-DAT-03', 'R-DAT-02']);
    expect(second.join('\n')).toContain('Vanished from the inventory, row kept (1): R-DAT-02');
  });

  it('check passes when every cited id is in the matrix and fails on an unknown id', () => {
    project();
    runExtract(root, () => {});
    expect(runCheck(root, () => {})).toBe(0);

    put('src/domain/other.ts', '// R-DAT-77..78 and R-ZZZ-01\n');
    const out: string[] = [];
    expect(runCheck(root, (l) => out.push(l))).toBe(1);
    const text = out.join('\n');
    expect(text).toContain('src/domain/other.ts:1  R-DAT-77 (written R-DAT-77..78)');
    expect(text).toContain('src/domain/other.ts:1  R-ZZZ-1 (written R-ZZZ-01)');
  });

  it('check skips a file that declares itself a fixture', () => {
    project();
    runExtract(root, () => {});
    put('tests/tools/fixture.test.ts', '// parity:ignore-file\n// R-ZZZ-01\n');
    expect(runCheck(root, () => {})).toBe(0);
  });

  it('check fails when the matrix does not exist yet', () => {
    project();
    expect(runCheck(root, () => {})).toBe(1);
  });

  it('mark writes statuses, modules and tests from the citations', () => {
    project();
    runExtract(root, () => {});
    expect(runMark(root, () => {})).toBe(0);
    expect(matrix().map((r) => [r.id, r.status, r.module, r.test, r.note])).toEqual([
      ['F-DAT-01', 'à faire', '', '', ''],
      ['R-DAT-02', 'fait', 'src/domain/dates.ts', 'tests/domain/dates.test.ts', ''],
      ['C-DAT-03', 'partiel', 'src/domain/dates.ts', '', 'sans test'],
    ]);
  });

  it('set writes a decision made by hand, which mark then keeps', () => {
    project();
    runExtract(root, () => {});
    const out: string[] = [];
    expect(runSet(root, { ids: expandIds('F-DAT-01, R-DAT-02'), status: 'amélioré', note: 'Undo of every gesture' }, (l) => out.push(l))).toBe(0);
    expect(out).toEqual(['Now "amélioré" (2): F-DAT-01, R-DAT-02']);
    runMark(root, () => {});
    expect(matrix().map((r) => [r.id, r.status, r.test, r.note])).toEqual([
      ['F-DAT-01', 'amélioré', '', 'Undo of every gesture'],
      ['R-DAT-02', 'amélioré', 'tests/domain/dates.test.ts', 'Undo of every gesture'],
      ['C-DAT-03', 'partiel', '', 'sans test'],
    ]);
    // Without a note the one written stays; a second run changes nothing.
    out.length = 0;
    expect(runSet(root, { ids: ['F-DAT-01'], status: 'amélioré' }, (l) => out.push(l))).toBe(0);
    expect(out).toEqual(['Already so (1): F-DAT-01']);
    expect(matrix()[0]!.note).toBe('Undo of every gesture');
  });

  it('set writes nothing for an unknown id or an unknown status', () => {
    project();
    runExtract(root, () => {});
    const before = readFile(root, MATRIX);
    const out: string[] = [];
    expect(runSet(root, { ids: ['F-DAT-01', 'R-ZZZ-09'], status: 'amélioré' }, (l) => out.push(l))).toBe(1);
    expect(runSet(root, { ids: ['F-DAT-01'], status: 'done' }, (l) => out.push(l))).toBe(1);
    expect(runSet(root, { ids: [], status: 'fait' }, (l) => out.push(l))).toBe(1);
    expect(out).toEqual([
      'ERROR: ids absent from the matrix, nothing written (1): R-ZZZ-09',
      'ERROR: unknown status "done". Known: à faire, partiel, fait, amélioré, remplacé, sans objet.',
      'ERROR: no id given.',
    ]);
    expect(readFile(root, MATRIX)).toBe(before);
  });
});

describe('ids given to set', () => {
  it('expands ranges and keeps each id once, in the order written', () => {
    expect(expandIds('R-APP-20..23,F-SMX-37; R-APP-22 C-APP-10')).toEqual(['R-APP-20', 'R-APP-21', 'R-APP-22', 'R-APP-23', 'F-SMX-37', 'C-APP-10']);
    expect(expandIds('nothing here')).toEqual([]);
  });

  it('applySet reports what changed without touching the other columns', () => {
    const rows: MatrixRow[] = [
      { id: 'R-APP-20', kind: 'R', area: 'APP', title: 'Undo', status: 'fait', module: 'src/a.ts', test: 'tests/a.test.ts', note: '' },
      { id: 'R-APP-21', kind: 'R', area: 'APP', title: 'Depth', status: 'amélioré', module: '', test: '', note: 'n' },
    ];
    expect(applySet(rows, ['R-APP-20', 'R-APP-21'], 'amélioré', 'n')).toEqual({ changed: ['R-APP-20'], unchanged: ['R-APP-21'], unknown: [], badStatus: false });
    expect(rows[0]).toEqual({ id: 'R-APP-20', kind: 'R', area: 'APP', title: 'Undo', status: 'amélioré', module: 'src/a.ts', test: 'tests/a.test.ts', note: 'n' });
  });
});
