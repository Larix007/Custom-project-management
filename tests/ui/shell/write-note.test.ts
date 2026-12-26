import { describe, expect, it } from 'vitest';
import type { Rec } from '../../../src/domain/model/records';
import type { EntityDef, FieldDef } from '../../../src/domain/model/schema';
import { writeDetail, type WriteNoteContext } from '../../../src/ui/shell/write-note';

const TASK = {
  key: 'task', label: 'Tâche', labelPlural: 'Tâches', titleField: 'title',
  fields: [
    { key: 'title', label: 'Titre', kind: 'text' }, { key: 'after', label: 'Prédécesseurs', kind: 'multiref', ref: 'task' },
    { key: 'due', label: 'Échéance', kind: 'date' }, { key: 'late', label: 'Retard', kind: 'number', derived: 'late' },
  ],
} as unknown as EntityDef;
const ctx: WriteNoteContext = {
  entityDef: (key) => (key === 'task' ? TASK : undefined), title: (_, rec) => String(rec.title ?? ''),
  value: (_: FieldDef, value) => (Array.isArray(value) ? value.join('; ') : String(value ?? '')), records: (count) => `${count} enregistrements`,
};
const rec = (id: string, more: Partial<Rec>): Rec => ({ id, title: 'Plan de tests', ...more }) as Rec;
const update = (before: Rec, after: Rec) => ({ entity: 'task', id: after.id, op: 'update' as const, before, after });

describe('the note of a write says what was written (§ 8 bis A)', () => {
  it('names the record, and the field with its new value when a single one was typed', () => {
    const change = update(rec('1', { after: [], late: 0 }), rec('1', { after: ['Recueillir les besoins'], late: 3 }));
    expect(writeDetail({ changes: [change] }, ctx)).toBe('Plan de tests · Prédécesseurs : Recueillir les besoins');
    // The interface punctuates it in its own language.
    expect(writeDetail({ changes: [change] }, { ...ctx, fieldValue: (field, value) => `${field}: ${value}` })).toBe('Plan de tests · Prédécesseurs: Recueillir les besoins');
    expect(writeDetail({ changes: [update(rec('1', { due: '2027-01-01' }), rec('1', { due: null }))] }, ctx)).toBe('Plan de tests · Échéance : —');
  });
  it('names the record alone when it was added, removed, renamed, or written in several fields', () => {
    expect(writeDetail({ changes: [{ entity: 'task', id: '1', op: 'insert', after: rec('1', {}) }] }, ctx)).toBe('Plan de tests');
    expect(writeDetail({ changes: [{ entity: 'task', id: '1', op: 'remove', before: rec('1', {}) }] }, ctx)).toBe('Plan de tests');
    expect(writeDetail({ changes: [update(rec('1', { title: 'Ancien' }), rec('1', {}))] }, ctx)).toBe('Plan de tests');
    expect(writeDetail({ changes: [update(rec('1', {}), rec('1', { due: '2027-01-01', after: ['x'] }))] }, ctx)).toBe('Plan de tests');
  });
  it('counts the records of the table worked in, and says nothing of what it does not know', () => {
    const two = [update(rec('1', {}), rec('1', { due: 'a' })), update(rec('2', {}), rec('2', { due: 'a' })), { entity: 'project', id: 'p', op: 'update' as const }];
    expect(writeDetail({ changes: two }, ctx)).toBe('2 enregistrements');
    expect(writeDetail({ changes: [] }, ctx)).toBe('');
    expect(writeDetail({ changes: [{ entity: '_setting', id: 's', op: 'insert' }] }, ctx)).toBe('');
  });
  it('shortens what does not fit in a note', () => {
    const said = writeDetail({ changes: [update(rec('1', {}), rec('1', { due: 'x'.repeat(200) }))] }, ctx);
    expect(said.length).toBeLessThan(110);
    expect(said.endsWith('…')).toBe(true);
  });
});
