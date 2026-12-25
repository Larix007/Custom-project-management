// The sections of a generated form and the fields a window takes although the engine computes them.
import { describe, expect, it } from 'vitest';
import type { EntityDef } from '../../../../src/domain/model/schema';
import { formGroups, lockedKeys } from '../../../../src/ui/kit/form/model';
import { leftField, orderedSections } from '../../../../src/ui/kit/form/sections';

const def = {
  key: 'item', label: 'Item', labelPlural: 'Items',
  fields: [
    { key: 'title', label: 'Title', kind: 'text', required: true },
    { key: 'start', label: 'Start', kind: 'date', derived: 'x.start', group: 'Schedule' },
    { key: 'end', label: 'End', kind: 'date', group: 'Schedule' },
    { key: 'estimate', label: 'Estimate', kind: 'money', readOnly: true, group: 'Budget' },
  ],
} as unknown as EntityDef;

describe('the sections of a generated form', () => {
  it('F-SCH-15 F-SCH-16 the sections the window names come first, in its order; a group it does not name follows as fields', () => {
    const sections = orderedSections([{ kind: 'fields', id: 'Budget', title: 'Budget' }, { kind: 'list', id: 'tasks', title: 'Tasks' }], ['', 'Budget', 'Schedule']);
    expect(sections.map((section) => `${section.kind}:${section.id}`)).toEqual(['fields:Budget', 'list:tasks', 'fields:', 'fields:Schedule']);
    expect(orderedSections(undefined, ['', 'Schedule']).map((section) => section.id)).toEqual(['', 'Schedule']);
  });

  it('F-SCH-14 something follows a field only when its entry changed since it was last left', () => {
    expect(leftField({ lead: '10' }, { lead: '10' }, 'lead')).toBe(false);
    expect(leftField({ lead: '10' }, { lead: '12' }, 'lead')).toBe(true);
    expect(leftField({ parts: ['a', 'b'] }, { parts: ['a', 'b'] }, 'parts')).toBe(false);
    expect(leftField({ parts: ['a'] }, { parts: ['a', 'b'] }, 'parts')).toBe(true);
  });

  it('F-SCH-12 F-SCH-14 a computed field the window takes is shown at creation and typed; the others stay out or locked', () => {
    const fieldsOf = (mode: 'create' | 'edit', unlocked?: string[]) => formGroups(def, mode, { unlocked }).flatMap((group) => group.fields.map((entry) => `${entry.field.key}${entry.locked ? ':locked' : ''}`));
    // As the entity describes it: nothing the engine owns before the record exists, locked afterwards.
    expect(fieldsOf('create')).toEqual(['title', 'end']);
    expect(fieldsOf('edit')).toEqual(['title', 'start:locked', 'end', 'estimate:locked']);
    // The window takes the start date: typed in both modes; the estimate is still the engine's.
    expect(fieldsOf('create', ['start'])).toEqual(['title', 'start', 'end']);
    expect(fieldsOf('edit', ['start'])).toEqual(['title', 'start', 'end', 'estimate:locked']);
    expect(lockedKeys(def, 'edit', { unlocked: ['start'] })).toEqual(['estimate']);
  });
});
