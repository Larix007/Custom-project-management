// THE dependency rules of the architecture (§ 3, § 8 bis C), checked on the
// imports of every file of src/. Four rings, dependencies inward only:
//
//   domain  <-  application  <-  infrastructure
//                    ^
//                    ui            packs -> domain types      main.tsx -> everything
//
// A file that breaks a rule is named with the import at fault.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type Ring = 'domain' | 'application' | 'infrastructure' | 'ui' | 'packs' | 'main';

/** Ring → the rings it may import from. Only the composition root sees everything. */
const RINGS: Record<Ring, Ring[]> = {
  domain: ['domain'],
  application: ['domain', 'application'],
  infrastructure: ['domain', 'application', 'infrastructure'],
  ui: ['domain', 'application', 'ui'],
  packs: ['domain', 'packs'],
  main: ['domain', 'application', 'infrastructure', 'ui', 'packs'],
};

/** Ring → the packages it may import (architecture § 2). */
const PACKAGES: Record<Ring, string[]> = {
  domain: [],
  application: [],
  infrastructure: ['fflate'],
  ui: ['preact', 'preact/hooks'],
  packs: [],
  main: ['preact'],
};

/**
 * The shared folders: the kernel every feature builds on. Any other folder of
 * `domain/`, `application/` or `ui/views/` is a feature, and a feature imports
 * no other feature — only its own slice in the inner rings and these.
 */
const SHARED = {
  // `personal`: what each user arranges for himself (saved views, profiles, dashboards, formats), shared by every screen.
  // `work`: the work items, their types, lines and dependencies, which every planning screen builds on.
  // `planning`: the date calculation, floats and baselines, which the schedule, Gantt and agenda screens build on.
  // `checkpoints`: milestones and approval gates, whose blocking rule runs in every transaction of a workspace.
  // `budget`: the ledger of monthly amounts, the computed scenario and the currencies, which the schedule (cost cells), the budget grid and the variance report build on.
  // `documents`: the files, links and quotes attached to the records, whose rules run in every transaction of a workspace and which the project archive carries.
  domain: ['model', 'util', 'data', 'lists', 'records', 'config', 'personal', 'work', 'planning', 'checkpoints', 'budget', 'documents'],
  // `tables`: the export of any table of the application (CSV, XLSX), shared by every screen that shows a grid.
  application: ['ports', 'commands', 'i18n', 'lists', 'records', 'config', 'plugins', 'tables', 'personal', 'work', 'planning', 'checkpoints', 'budget', 'documents'],
  views: ['records'],
} as const;

/** Inside the kernel, what each shared folder may import from its own ring. */
const KERNEL: Record<string, string[]> = {
  'domain/model': [],
  'domain/util': ['model'],
  'domain/data': ['model', 'util'],
  'domain/lists': ['model', 'util'],
  'domain/records': ['model', 'util', 'data', 'lists'],
  'domain/config': ['model', 'util', 'data', 'lists'],
  'domain/personal': ['model', 'util', 'data', 'records'],
  'domain/work': ['model', 'util', 'data', 'lists', 'records', 'config'],
  'domain/planning': ['model', 'util', 'data', 'lists', 'records', 'config', 'work'],
  'domain/checkpoints': ['model', 'util', 'data', 'lists', 'records', 'config', 'work'],
  'domain/budget': ['model', 'util', 'data', 'lists', 'records', 'config', 'work'],
  'domain/documents': ['model', 'util', 'data', 'lists', 'records', 'config'],
  'application/ports': [],
  'application/commands': ['ports'],
  'application/i18n': ['ports'],
  'application/lists': ['ports'],
  'application/records': ['ports'],
  'application/config': ['ports', 'lists'],
  'application/plugins': ['ports', 'commands', 'config'],
  'application/work': ['ports', 'commands', 'i18n', 'lists', 'records', 'config'],
  'application/planning': ['ports', 'commands', 'i18n', 'lists', 'records', 'config', 'work'],
  'application/checkpoints': ['ports', 'commands', 'i18n', 'lists', 'records', 'config', 'work'],
  'application/budget': ['ports', 'commands', 'i18n', 'lists', 'records', 'config', 'work'],
  'application/tables': ['ports'],
  'application/personal': ['ports', 'commands'],
  'application/documents': ['ports', 'commands', 'i18n', 'lists', 'records', 'config'],
};

/** The layers of the interface: the kit knows no screen, the shell knows no view. */
const UI_LAYERS: Record<string, string[]> = { kit: ['kit'], shell: ['kit', 'shell'], views: ['kit', 'shell', 'views'] };

const MAX_LINES = 450;
const INVENTORY_AREAS = ['MAN', 'DAT', 'SMX', 'SCH', 'PLN', 'BUD', 'VAR', 'IMP', 'CFG', 'APP', 'GAP'];

interface Place {
  ring: Ring | 'unknown';
  /** domain/application/infrastructure/packs: the folder under the ring; ui: the layer (kit, shell, views). */
  folder: string;
  /** ui/views only: the view folder. */
  view?: string;
}

/** "src/application/config/seed" → application, config. Works for a file and for a folder (a barrel). */
function place(path: string): Place {
  const parts = path.split('/');
  if (parts[0] !== 'src') return { ring: 'unknown', folder: '' };
  if (parts.length === 2) return { ring: /^main(\.tsx)?$/.test(parts[1]!) ? 'main' : 'unknown', folder: '' };
  const ring = parts[1]!;
  // A file directly under a ring belongs to no folder: every module lives in one.
  const folder = parts.length > 3 || !/\.tsx?$/.test(parts[2] ?? '') ? parts[2] ?? '' : '';
  if (ring === 'ui') return { ring: 'ui', folder, view: folder === 'views' ? parts[3]?.replace(/\.tsx?$/, '') : undefined };
  if (ring === 'domain' || ring === 'application' || ring === 'infrastructure' || ring === 'packs') return { ring, folder };
  return { ring: 'unknown', folder };
}

interface Import {
  spec: string;
  /** `import type` / `export type`: erased at build time. */
  typeOnly: boolean;
  /** The package name, or the path under src/ of what is imported. */
  target: string;
  isPackage: boolean;
  to: Place;
}

interface Source {
  path: string;
  at: Place;
  text: string;
  /** The text without comments nor string contents: what the code really names. */
  code: string;
  lines: number;
  imports: Import[];
}

function resolve(fromPath: string, spec: string): string {
  const parts = fromPath.split('/').slice(0, -1);
  for (const segment of spec.split('/')) {
    if (segment === '.' || segment === '') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  return parts.join('/');
}

const IMPORT = /(?:^|\n)\s*(import|export)(\s+type)?\s[^;'"]*?from\s+'([^']+)'|(?:^|\n)\s*import\s+'([^']+)'|\bimport\(\s*'([^']+)'\s*\)/g;

const FILES: Source[] = Object.entries(SOURCES)
  .map(([key, text]) => ({ path: key.replace(/^.*\/src\//, 'src/'), text }))
  .filter(({ path }) => !path.endsWith('.d.ts'))
  .map(({ path, text }) => {
    const imports = Array.from(text.matchAll(IMPORT), (match): Import => {
      const spec = match[3] ?? match[4] ?? match[5]!;
      const isPackage = !spec.startsWith('.');
      const target = isPackage ? spec : resolve(path, spec);
      return { spec, typeOnly: match[2] !== undefined, target, isPackage, to: isPackage ? { ring: 'unknown', folder: '' } : place(target) };
    });
    const code = text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g, "''");
    return { path, at: place(path), text, code, lines: text.split('\n').length, imports };
  });

const local = (file: Source): Import[] => file.imports.filter((imported) => !imported.isPackage && !/\.(css|json)$/.test(imported.spec));
const inRing = (...rings: string[]): Source[] => FILES.filter((file) => rings.includes(file.at.ring));

/** The feature slice a place belongs to, when it is one: the folder under domain/, application/ or ui/views/. */
function sliceOf(at: Place): { area: 'domain' | 'application' | 'views'; name: string } | undefined {
  if (at.ring === 'domain' || at.ring === 'application') return { area: at.ring, name: at.folder };
  if (at.ring === 'ui' && at.folder === 'views' && at.view) return { area: 'views', name: at.view };
  return undefined;
}

const isShared = (slice: { area: 'domain' | 'application' | 'views'; name: string }): boolean =>
  (SHARED[slice.area] as readonly string[]).includes(slice.name);

describe('architecture: the four rings', () => {
  it('reads the sources and resolves their imports', () => {
    expect(FILES.length).toBeGreaterThan(150);
    expect(place('src/application/config/seed.ts')).toEqual({ ring: 'application', folder: 'config' });
    expect(place('src/domain/records')).toEqual({ ring: 'domain', folder: 'records' });
    expect(place('src/ui/views/records/RecordList.tsx')).toEqual({ ring: 'ui', folder: 'views', view: 'records' });
    expect(place('src/main.tsx').ring).toBe('main');
    expect(resolve('src/ui/kit/grid/DataGrid.tsx', '../../../domain/model/schema')).toBe('src/domain/model/schema');
    const store = FILES.find((file) => file.path === 'src/infrastructure/store/store.ts')!;
    expect(store.imports.map((imported) => imported.to.ring)).toEqual(expect.arrayContaining(['domain', 'application', 'infrastructure']));
    const typed = FILES.find((file) => file.path === 'src/packs/generic/index.ts')!.imports.find((imported) => imported.to.ring === 'domain')!;
    expect(typed.typeOnly).toBe(true);
  });

  it('keeps every file in a folder of a known ring; src/main.tsx is the only file at the root', () => {
    const lost = FILES.filter((file) => file.at.ring === 'unknown' || (file.at.ring !== 'main' && file.at.folder === ''));
    expect(lost.map((file) => file.path)).toEqual([]);
    expect(FILES.filter((file) => file.at.ring === 'ui' && !(file.at.folder in UI_LAYERS)).map((file) => file.path)).toEqual([]);
    expect(FILES.filter((file) => file.at.ring === 'ui' && file.at.folder === 'views' && !file.at.view).map((file) => file.path)).toEqual([]);
  });

  it('writes every import so that these rules read it: a single-quoted literal, never a computed path nor require()', () => {
    // The rules below read `from '…'`, `import '…'` and `import('…')`: any other writing would pass unseen.
    const unseen = /\bfrom\s*["`]|(?:^|\n)\s*import\s*["`]|\bimport\s*\(\s*[^'\s)]|\brequire\s*\(/;
    const found = FILES.flatMap((file) => {
      const bare = file.text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
      const match = unseen.exec(bare);
      return match ? [`${file.path}: ${match[0].trim()}`] : [];
    });
    expect(found).toEqual([]);
    // What the reader of imports sees and what it would miss, on examples.
    expect('import a from "../infrastructure/x";').toMatch(unseen);
    expect('const m = await import(path);').toMatch(unseen);
    expect('const m = await import(`../packs/${name}`);').toMatch(unseen);
    expect('const fs = require(\'fs\');').toMatch(unseen);
    expect("import { a } from '../domain/model/x';\nconst m = await import('./lazy');").not.toMatch(unseen);
  });

  it('imports inward only: each ring imports the rings it is allowed to, and nothing imports the composition root', () => {
    const broken: string[] = [];
    for (const file of FILES) {
      for (const imported of local(file)) {
        const allowed = RINGS[file.at.ring as Ring] ?? [];
        if (imported.to.ring === 'unknown' || !allowed.includes(imported.to.ring)) broken.push(`${file.path} imports ${imported.spec}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('never lets the interface read an adapter: ui imports nothing of infrastructure nor of a pack', () => {
    const reached = inRing('ui').flatMap((file) => local(file)
      .filter((imported) => imported.to.ring === 'infrastructure' || imported.to.ring === 'packs')
      .map((imported) => `${file.path} imports ${imported.spec}`));
    expect(reached).toEqual([]);
  });

  it('keeps the packs as data: they import their own files and the TYPES of the domain, nothing else', () => {
    const broken = inRing('packs').flatMap((file) => file.imports
      .filter((imported) => {
        if (imported.isPackage) return true;
        if (imported.to.ring === 'packs') return imported.to.folder !== file.at.folder;
        return !(imported.to.ring === 'domain' && imported.typeOnly);
      })
      .map((imported) => `${file.path} imports ${imported.spec}`));
    expect(broken).toEqual([]);
  });

  it('uses only the packages its ring is allowed', () => {
    const broken = FILES.flatMap((file) => file.imports
      .filter((imported) => imported.isPackage && !(PACKAGES[file.at.ring as Ring] ?? []).includes(imported.spec))
      .map((imported) => `${file.path} imports ${imported.spec}`));
    expect(broken).toEqual([]);
  });
});

describe('architecture: features and shared folders', () => {
  it('lists shared folders that exist, each with its own rule inside the kernel', () => {
    for (const area of ['domain', 'application'] as const) {
      for (const name of SHARED[area]) {
        expect(FILES.some((file) => file.at.ring === area && file.at.folder === name), `${area}/${name}`).toBe(true);
        expect(KERNEL[`${area}/${name}`], `${area}/${name}`).toBeDefined();
      }
    }
    for (const name of SHARED.views) expect(FILES.some((file) => file.at.view === name), `views/${name}`).toBe(true);
    expect(Object.keys(KERNEL).sort()).toEqual([...SHARED.domain.map((n) => `domain/${n}`), ...SHARED.application.map((n) => `application/${n}`)].sort());
  });

  it('never lets a feature import another feature: only its own slice and the shared folders', () => {
    const broken: string[] = [];
    for (const file of FILES) {
      const from = sliceOf(file.at);
      if (!from) continue;
      for (const imported of local(file)) {
        const to = sliceOf(imported.to);
        if (!to || (to.area === from.area && to.name === from.name)) continue;
        const sameRing = to.area === from.area;
        const ok = sameRing && isShared(from) && from.area !== 'views'
          // The kernel has its own order: model <- util <- data, lists <- records…
          ? KERNEL[`${from.area}/${from.name}`]!.includes(to.name)
          // A feature: the shared folders, and its own slice in the inner rings.
          : isShared(to) || (!sameRing && to.name === from.name);
        if (!ok) broken.push(`${file.path} imports ${imported.spec}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('layers the interface: the kit knows no screen and only the kernel, the shell knows no view', () => {
    const broken: string[] = [];
    for (const file of inRing('ui')) {
      for (const imported of local(file)) {
        if (imported.to.ring === 'ui' && !UI_LAYERS[file.at.folder]!.includes(imported.to.folder)) {
          broken.push(`${file.path} imports ${imported.spec}`);
        }
        const to = sliceOf(imported.to);
        if (file.at.folder === 'kit' && to && to.area !== 'views' && !isShared(to)) broken.push(`${file.path} imports ${imported.spec}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it('plugs every view folder in through its own register function, known to the composition root only', () => {
    const views = Array.from(new Set(FILES.map((file) => file.at.view).filter((view): view is string => view !== undefined)));
    expect(views.length).toBeGreaterThan(2);
    const main = FILES.find((file) => file.at.ring === 'main')!;
    for (const view of views) {
      const register = FILES.find((file) => file.path === `src/ui/views/${view}/register.ts`);
      expect(register, `src/ui/views/${view}/register.ts`).toBeDefined();
      expect(register!.text).toMatch(/export const register: Register\b/);
      expect(main.imports.map((imported) => imported.target)).toContain(`src/ui/views/${view}/register`);
      // Outside the folder, the composition root is the only one to name a view that is not shared.
      if ((SHARED.views as readonly string[]).includes(view)) continue;
      const users = FILES.filter((file) => file.at.view !== view && file.imports.some((imported) => imported.to.view === view));
      expect(users.map((file) => file.path), `who imports views/${view}`).toEqual(['src/main.tsx']);
    }
  });
});

describe('architecture: what the code may touch', () => {
  it('gives the domain and the application no access to the DOM nor to the browser: they run under Node', () => {
    const forbidden = /\b(document|window|navigator|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|WebSocket|alert|location)\s*[.(]/;
    const found = inRing('domain', 'application', 'packs').flatMap((file) => {
      const match = forbidden.exec(file.code);
      return match ? [`${file.path}: ${match[0]}`] : [];
    });
    expect(found).toEqual([]);
  });

  it('keeps the domain pure: no clock, no randomness, no timer, no global', () => {
    const impure = /\bDate\.now\s*\(|\bnew Date\(\s*\)|\bMath\.random\b|\bglobalThis\b|\bset(Timeout|Interval)\s*\(|\bcrypto\s*\./;
    const found = inRing('domain', 'packs').flatMap((file) => {
      const match = impure.exec(file.code);
      return match ? [`${file.path}: ${match[0]}`] : [];
    });
    expect(found).toEqual([]);
  });

  it('keeps the use cases deterministic: the application reads the time and draws its ids through its ports only', () => {
    // A timer may wait (the autosave); the instant and the randomness come from the Clock and IdGenerator ports.
    const impure = /\bDate\.now\s*\(|\bnew Date\(\s*\)|\bMath\.random\b|\bcrypto\s*\.|\bperformance\s*\./;
    const found = inRing('application').flatMap((file) => {
      const match = impure.exec(file.code);
      return match ? [`${file.path}: ${match[0]}`] : [];
    });
    expect(found).toEqual([]);
  });

  it('lets the interface write through use cases only: no screen opens a transaction nor deletes or restores by itself', () => {
    // Undo, redo and the read-only lock are the history itself, not a write of data: the shell may ask the port for them.
    const writes = /\b(?:store|writer)\s*\.\s*(tx|tryTx|group|softDelete|restore|setMeta|insert|update|remove|load|loadHistory)\s*\(/;
    const found = inRing('ui').flatMap((file) => {
      const match = writes.exec(file.code);
      return match ? [`${file.path}: ${match[0]}`] : [];
    });
    expect(found).toEqual([]);
  });

  it('never reaches the network', () => {
    const words = /\bfetch\s*\(|\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/;
    expect(FILES.filter((file) => words.test(file.code)).map((file) => file.path)).toEqual([]);
  });

  it('keeps the files small', () => {
    expect(FILES.filter((file) => file.lines > MAX_LINES).map((file) => `${file.path}: ${file.lines} lines`)).toEqual([]);
  });

  it('cites inventory ids that are well formed', () => {
    const ids = new Set<string>();
    for (const file of FILES) for (const match of file.text.matchAll(/\b[RFC]-[A-Z]{2,4}-\d+\b/g)) ids.add(match[0]);
    expect(ids.size).toBeGreaterThan(30);
    const wellFormed = new RegExp(`^[RFC]-(${INVENTORY_AREAS.join('|')})-\\d{2,3}$`);
    expect([...ids].filter((id) => !wellFormed.test(id))).toEqual([]);
  });
});
