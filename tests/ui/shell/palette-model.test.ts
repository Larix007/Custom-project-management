import { describe, expect, it } from 'vitest';
import { groupPalette, paletteScore, searchPalette, type PaletteItem } from '../../../src/ui/shell/palette-model';

const ITEMS: PaletteItem[] = [
  { id: 'r1', kind: 'record', title: 'Développement du portail', subtitle: 'Tâche · Refonte', keywords: 'T0007' },
  { id: 'r2', kind: 'record', title: 'Plan de tests', subtitle: 'Tâche · Refonte', keywords: 'T0008' },
  { id: 'r3', kind: 'record', title: 'Refonte du portail client', subtitle: 'Projet', keywords: 'ATLAS P001' },
  { id: 'n1', kind: 'navigate', title: 'Aller à Projets' },
  { id: 'c1', kind: 'command', title: 'Exporter l’espace de travail' },
  { id: 'c2', kind: 'command', title: 'Importer un espace de travail…', disabled: 'Lecture seule' },
  { id: 'k1', kind: 'create', title: 'Nouveau projet' },
];
const ids = (items: PaletteItem[]): string[] => items.map((item) => item.id);

describe('command palette', () => {
  it('offers everything but the records until something is typed, creation first', () => {
    expect(ids(searchPalette(ITEMS, ''))).toEqual(['k1', 'n1', 'c1', 'c2']);
    expect(ids(searchPalette(ITEMS, '   '))).toEqual(['k1', 'n1', 'c1', 'c2']);
  });

  it('finds without accents or capitals, every word being required', () => {
    expect(ids(searchPalette(ITEMS, 'developpement'))).toEqual(['r1']);
    expect(ids(searchPalette(ITEMS, 'PORTAIL refonte'))).toEqual(['r3', 'r1']);
    expect(searchPalette(ITEMS, 'portail budget')).toEqual([]);
  });

  it('finds a record by its code or id', () => {
    expect(ids(searchPalette(ITEMS, 'atlas'))).toEqual(['r3']);
    expect(ids(searchPalette(ITEMS, 't0008'))).toEqual(['r2']);
  });

  it('ranks a title that starts with the text before a word that does, before the rest', () => {
    const start = paletteScore(ITEMS[1]!, 'plan');
    const word = paletteScore(ITEMS[1]!, 'tests');
    const inside = paletteScore(ITEMS[1]!, 'est');
    const keyword = paletteScore(ITEMS[1]!, 'refonte');
    expect(start).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(inside);
    expect(inside).toBeGreaterThan(keyword);
    expect(keyword).toBeGreaterThan(0);
    expect(paletteScore(ITEMS[1]!, 'zzz')).toBe(0);
  });

  it('puts the exact title first', () => {
    const items: PaletteItem[] = [
      { id: 'a', kind: 'record', title: 'Plan de tests détaillé' },
      { id: 'b', kind: 'record', title: 'Plan de tests' },
    ];
    expect(ids(searchPalette(items, 'plan de tests'))).toEqual(['b', 'a']);
  });

  it('treats what is typed as text, never as a pattern', () => {
    const items: PaletteItem[] = [{ id: 'a', kind: 'record', title: 'Lot (A+B) [v2]' }];
    expect(ids(searchPalette(items, '(a+b)'))).toEqual(['a']);
    expect(ids(searchPalette(items, '[v2]'))).toEqual(['a']);
    expect(searchPalette(items, '.*')).toEqual([]);
  });

  it('keeps a command that cannot run, with its reason', () => {
    expect(searchPalette(ITEMS, 'importer')[0]).toMatchObject({ id: 'c2', disabled: 'Lecture seule' });
  });

  it('cuts the answer at the limit', () => {
    const many = Array.from({ length: 100 }, (_, index): PaletteItem => ({ id: `r${index}`, kind: 'record', title: `Tâche ${index}` }));
    expect(searchPalette(many, 'tache')).toHaveLength(40);
    expect(searchPalette(many, 'tache', 5)).toHaveLength(5);
  });

  it('groups neighbours of the same kind under one heading, the order kept', () => {
    const groups = groupPalette(searchPalette(ITEMS, ''));
    expect(groups.map((group) => [group.kind, group.items.length])).toEqual([['create', 1], ['navigate', 1], ['command', 2]]);
    expect(groupPalette([])).toEqual([]);
  });
});
