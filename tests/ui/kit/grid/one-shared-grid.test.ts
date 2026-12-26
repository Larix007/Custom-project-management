// Architecture § 8 bis B, to the letter: EVERY table of the application is the
// ONE shared grid (src/ui/kit/grid), with all its features. A plain <table>
// written anywhere else in the interface fails here; so does a hosting view
// that draws its own grid element or goes around the kit.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const STYLES = import.meta.glob('../../../../src/ui/**/*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const short = (path: string): string => path.replace(/^.*\/src\//, 'src/');

/**
 * The only files of the interface that may write a table element, each with its reason. A layout
 * that is NOT a data table (a few named figures, a calendar, form rows) is written with other
 * elements (dl, CSS grid, role="grid" buttons): it needs no entry here.
 */
const ALLOWED: Record<string, string> = {
  'src/ui/kit/grid/DataGrid.tsx': 'the shared grid itself: its one table element',
  'src/ui/kit/grid/clipboard-html.ts': 'no element: the HTML text a spreadsheet reads from and writes to the clipboard',
};

/** Comments left aside: a sentence may speak of a table. */
const code = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const TABLE_ELEMENT = /<\/?(table|thead|tbody|tfoot|tr|td|th)\b/;
const GRID_PARTS = new Set(['DataGrid.tsx', 'GridBody.tsx', 'GridHeader.tsx', 'clipboard-html.ts']);

describe('one shared grid for every table (architecture § 8 bis B)', () => {
  it('reads the sources of the interface', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(200);
    expect(Object.keys(SOURCES).map(short)).toContain('src/ui/kit/grid/DataGrid.tsx');
  });

  it('no <table> is written in src/ui outside the shared grid', () => {
    const found = Object.entries(SOURCES).filter(([, source]) => /<table\b/.test(code(source))).map(([path]) => short(path)).sort();
    expect(found.filter((path) => !(path in ALLOWED))).toEqual([]);
    // The allow-list holds nothing that is no longer true.
    expect(Object.keys(ALLOWED).sort()).toEqual(found);
  });

  it('no row, cell or header element is written outside the parts of the shared grid', () => {
    const found = Object.entries(SOURCES)
      .filter(([path, source]) => !(short(path).startsWith('src/ui/kit/grid/') && GRID_PARTS.has(path.slice(path.lastIndexOf('/') + 1))) && TABLE_ELEMENT.test(code(source)))
      .map(([path]) => short(path));
    expect(found).toEqual([]);
  });

  it('no view builds a table with createElement or a table display in its styles', () => {
    const built = Object.entries(SOURCES).filter(([, source]) => /(createElement|h)\(\s*['"](table|tr|td|th)['"]/.test(code(source))).map(([path]) => short(path));
    // The one exception is the grid itself on paper: the same rows and columns written for the printer (F-APP-06).
    expect(built).toEqual(['src/ui/kit/grid/print.ts']);
    const styled = Object.entries(STYLES).filter(([path, css]) => !short(path).startsWith('src/ui/kit/grid/') && /display:\s*(table|table-row|table-cell)\b/.test(css)).map(([path]) => short(path));
    expect(styled).toEqual([]);
  });

  it('the views take the grid from the kit and never reach inside it', () => {
    const inside = /from '[^']*kit\/grid\/(?!index')[^']+'/;
    const reaching = Object.entries(SOURCES)
      .filter(([path, source]) => short(path).startsWith('src/ui/views/') && inside.test(source))
      .map(([path, source]) => `${short(path)}: ${inside.exec(source)?.[0] ?? ''}`);
    // The types of the grid may be named directly; everything that runs comes through the index of the kit.
    expect(reaching.filter((line) => !line.endsWith("kit/grid/types'"))).toEqual([]);
  });

  it('this guard sees a table: a view that writes one is found', () => {
    expect(/<table\b/.test(code('export const View = () => <div><table class="table"><tbody /></table></div>;'))).toBe(true);
    expect(/<table\b/.test(code('// a <table> in a sentence\nexport const x = 1; /* <table> */'))).toBe(false);
    expect(TABLE_ELEMENT.test(code('const row = <tr><td>1</td></tr>;'))).toBe(true);
  });
});
