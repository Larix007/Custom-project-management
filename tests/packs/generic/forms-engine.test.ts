// The record windows are ONE engine a pack configures (`features.forms`): the generic pack declares none and keeps
// the form as its entities describe it; the same engine arranges a window described on its own entities.
import { describe, expect, it } from 'vitest';
import { arrangeSections, listWindowsOf, readFormsFeature, shownViews, windowSpecOf, windowTitle } from '../../../src/domain/config/form-windows';
import { GENERIC_PACK } from '../../../src/packs/generic';

const schema = GENERIC_PACK.entities;
const entity = (key: string) => schema.find((def) => def.key === key)!;

describe('the record windows on the generic pack', () => {
  it('F-SCH-12 F-SCH-16 without a `forms` feature every window is the form of the entity: its groups, the generic title, no list window', () => {
    const feature = readFormsFeature(GENERIC_PACK.features.forms);
    expect(feature).toEqual({});
    const spec = windowSpecOf(feature, 'workItem');
    expect(windowTitle(spec, { mode: 'create', label: 'Tâche', fallback: 'Nouvelle tâche', readOnlyWord: 'Lecture seule' })).toBe('Nouvelle tâche');
    expect(arrangeSections(spec, ['', 'Dates'], 'edit').map((section) => `${section.kind}:${section.id}`)).toEqual(['fields:', 'fields:Dates']);
    expect(shownViews(spec, arrangeSections(spec, ['', 'Dates'], 'edit'))).toEqual([]);
    for (const def of schema) expect(listWindowsOf(feature, def, schema)).toEqual([]);
  });

  it('F-SCH-16 F-SCH-30 the same engine serves any pack: a list window described on the entities of the generic pack hangs under its parent', () => {
    const feature = readFormsFeature({
      forms: { gateCriterion: { titles: { create: 'Nouveau critère' }, lockedOnEdit: ['gate'] } },
      windows: [{ id: 'criteria', entity: 'gateCriterion', parentField: 'gate', title: 'Critères - {parent}', columns: [{ field: 'label' }, { field: 'met' }, { field: 'note' }] }],
    });
    expect(listWindowsOf(feature, entity('gate'), schema).map((window) => window.id)).toEqual(['criteria']);
    expect(listWindowsOf(feature, entity('project'), schema)).toEqual([]);
    const fields = new Set(entity('gateCriterion').fields.map((field) => field.key));
    expect(feature.windows![0]!.columns.every((column) => column.field !== undefined && fields.has(column.field))).toBe(true);
    expect(windowTitle(windowSpecOf(feature, 'gateCriterion'), { mode: 'create', label: 'Critère', fallback: 'x', readOnlyWord: 'Lecture seule' })).toBe('Nouveau critère');
  });
});
