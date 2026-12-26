// The columns the tables of settings share (architecture § 8 bis B): a choice
// read from its value or its label, a box read from the words of a sheet -
// the same reading for a cell typed, pasted or filled.
import { describe, expect, it } from 'vitest';
import { checkColumn, choiceColumn, readCheck, readChoice } from '../../../../src/ui/kit/grid/choice-column';
import { defaultMenuItems } from '../../../../src/ui/kit/grid/default-menu';
import type { GridActionId, GridApi } from '../../../../src/ui/kit/grid/types';

const t = (key: string, params?: Record<string, unknown>): string => (key === 'kit.yes' ? 'Oui' : key === 'kit.no' ? 'Non' : `${key}${params ? ` ${JSON.stringify(params)}` : ''}`);
const CHOICES = [{ value: 'h1', label: 'Titre' }, { value: 'h2', label: 'Échéance' }, { value: 'h3', label: 'Titre' }];

describe('choice column of the shared grid', () => {
  it('reads a value, a label (case and accents aside) and an empty text; refuses the rest with its reason', () => {
    expect(readChoice(CHOICES, 'h2', t)).toEqual({ ok: true, value: 'h2' });
    expect(readChoice(CHOICES, ' echeance ', t)).toEqual({ ok: true, value: 'h2' });
    expect(readChoice(CHOICES, '', t)).toEqual({ ok: true, value: '' });
    expect(readChoice(CHOICES, 'Autre', t)).toMatchObject({ ok: false, problem: expect.stringContaining('grid.choice.unknown') });
    // Two choices of the same label: the grid does not guess.
    expect(readChoice(CHOICES, 'Titre', t)).toMatchObject({ ok: false, problem: expect.stringContaining('grid.choice.ambiguous') });
  });

  it('shows the label of the value held, "none" in its words, and is edited in the list of the cell', () => {
    const column = choiceColumn<{ held: string }>({ id: 'header', title: 'Header', none: '(none)', choices: () => CHOICES, value: (row) => row.held }, t);
    expect(column.text?.({ held: 'h2' })).toBe('Échéance');
    expect(column.text?.({ held: '' })).toBe('(none)');
    expect(column.choices?.({ held: '' })).toBe(CHOICES);
    expect(column.editable).toBe(true);
    // No series on a choice: a fill copies.
    expect(column.series).toBe(false);
    expect(column.parse?.('(none)', { held: 'h2' })).toEqual({ ok: true, value: '' });
    expect(column.parse?.('h3', { held: 'h2' })).toEqual({ ok: true, value: 'h3' });
  });
});

describe('check column of the shared grid', () => {
  it('reads the words of a sheet for yes and no, in both languages and in that of the user', () => {
    for (const yes of ['true', 'TRUE', '1', 'x', 'yes', 'Oui', 'oui']) expect(readCheck(yes, t)).toEqual({ ok: true, value: true });
    for (const no of ['false', '0', '', 'No', 'non', 'Non']) expect(readCheck(no, t)).toEqual({ ok: true, value: false });
    expect(readCheck('maybe', t)).toMatchObject({ ok: false, problem: expect.stringContaining('grid.check.unknown') });
  });

  it('is a box of the grid: toggled in place, shown as yes or no, locked with its reason', () => {
    const column = checkColumn<{ on: boolean; fixed?: boolean }>({ id: 'shown', title: 'Shown', value: (row) => row.on, editable: (row) => (row.fixed ? 'Required' : true) }, t);
    expect(column.kind).toBe('bool');
    expect(column.text?.({ on: true })).toBe('Oui');
    expect(column.editText?.({ on: false })).toBe('false');
    expect(typeof column.editable === 'function' ? column.editable({ on: true, fixed: true }) : column.editable).toBe('Required');
    expect(column.parse?.('true', { on: false })).toEqual({ ok: true, value: true });
  });
});

describe('default context menu of the shared grid (architecture § 8 bis B)', () => {
  const api = (off: Partial<Record<GridActionId, string>> = {}): GridApi => ({ can: (action: GridActionId) => off[action] ?? true, run: () => undefined } as unknown as GridApi);
  const ids = (items: ReturnType<typeof defaultMenuItems>): string[] => items.map((item) => (item.kind === 'separator' ? '-' : item.id));

  it('offers clipboard, fill, selection, find, filters, columns and both exports on a table that can be written', () => {
    expect(ids(defaultMenuItems(api(), t, { writable: true, offered: () => true }))).toEqual([
      'cut', 'copy', 'paste', 'clear', '-', 'fillDown', 'fillRight', '-', 'selectAll', 'find', 'clearFilters', 'columns', 'autoFit', '-', 'exportXlsx', 'exportCsv',
    ]);
  });

  it('leaves out what writes on a read-only table, and what the grid does not offer', () => {
    expect(ids(defaultMenuItems(api(), t, { writable: false, offered: (action) => action !== 'exportCsv' && action !== 'find' }))).toEqual([
      'copy', '-', 'selectAll', 'clearFilters', 'columns', 'autoFit', '-', 'exportXlsx',
    ]);
  });

  it('greys a line that cannot run now with its reason', () => {
    const items = defaultMenuItems(api({ clearFilters: 'No filter' }), t, { writable: false, offered: () => true });
    expect(items.find((item) => item.kind === 'command' && item.id === 'clearFilters')).toMatchObject({ enabled: false, reason: 'No filter' });
    expect(items.find((item) => item.kind === 'command' && item.id === 'copy')).toMatchObject({ enabled: true, label: 'grid.menu.copy' });
  });
});
