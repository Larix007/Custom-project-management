// The layers of the interface (architecture § 3, § 8 bis C): the kit knows
// no screen, the shell knows no view, nothing under src/ui knows a pack.
// Only the composition root (src/app.tsx) assembles them.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../src/ui/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Layer → the layers it may import from. */
const ALLOWED: Record<string, string[]> = {
  kit: ['core', 'kit'],
  shell: ['core', 'kit', 'shell'],
  views: ['core', 'kit', 'shell', 'views'],
};
const MAX_LINES = 450;

interface Source {
  path: string;
  layer: string;
  text: string;
  lines: number;
  targets: { spec: string; layer: string }[];
}

/** "src/ui/kit/grid/x.ts" + "../../core/y" → the top folders of what is imported. */
function layerOf(fromPath: string, spec: string): string {
  if (!spec.startsWith('.')) return 'package';
  const parts = fromPath.split('/').slice(0, -1);
  for (const segment of spec.split('/')) {
    if (segment === '.') continue;
    if (segment === '..') parts.pop();
    else parts.push(segment);
  }
  // parts: src / (ui / <layer> | core | packs) / …
  if (parts[1] === 'ui') return parts[2] ?? 'ui';
  return parts[1] ?? 'outside';
}

const FILES: Source[] = Object.entries(SOURCES).map(([key, text]) => {
  const path = key.replace(/^.*\/src\//, 'src/');
  const specs = Array.from(text.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+'([^']+)'|(?:^|\n)import\s+'([^']+)'/g), (match) => match[1] ?? match[2]!);
  return {
    path, text, layer: path.split('/')[2]!, lines: text.split('\n').length,
    targets: specs.map((spec) => ({ spec, layer: layerOf(path, spec) })),
  };
});

describe('layers of the interface', () => {
  it('reads the sources', () => {
    expect(FILES.length).toBeGreaterThan(60);
    expect(layerOf('src/ui/kit/grid/DataGrid.tsx', '../../../core/model/schema')).toBe('core');
    expect(layerOf('src/ui/views/records/RecordList.tsx', '../../shell/app-context')).toBe('shell');
    expect(layerOf('src/ui/shell/Shell.tsx', '../../packs/generic')).toBe('packs');
  });

  it('keeps every file in a known layer', () => {
    expect(FILES.filter((file) => !(file.layer in ALLOWED)).map((file) => file.path)).toEqual([]);
  });

  it('imports inward only: kit <- shell <- views, and never a pack', () => {
    const broken = FILES.flatMap((file) => file.targets
      .filter((target) => target.layer !== 'package' && !ALLOWED[file.layer]!.includes(target.layer))
      .map((target) => `${file.path} imports ${target.spec}`));
    expect(broken).toEqual([]);
  });

  it('uses no package beyond preact', () => {
    const packages = new Set(FILES.flatMap((file) => file.targets.filter((target) => target.layer === 'package').map((target) => target.spec)));
    expect([...packages].sort()).toEqual(['preact', 'preact/hooks']);
  });

  it('keeps files small', () => {
    expect(FILES.filter((file) => file.lines > MAX_LINES).map((file) => `${file.path}: ${file.lines} lines`)).toEqual([]);
  });

  it('never reaches the network', () => {
    const words = /\bfetch\s*\(|\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/;
    expect(FILES.filter((file) => words.test(file.text)).map((file) => file.path)).toEqual([]);
  });
});
