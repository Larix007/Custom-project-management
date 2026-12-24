import { describe, expect, it } from 'vitest';
import { configFileName, configFileProblem, readConfigFile, serializeConfigFile, type ConfigFile } from '../../../src/domain/config/config-file';
import { applyOverrides } from '../../../src/domain/config/effective-pack';
import {
  arrangeFields, cleanLayout, isEmptyLayout, mergeLayouts, moveField, setFieldGroup, setFieldHidden, withLayout, workspaceLayout,
} from '../../../src/domain/config/form-layout';
import { labelCatalogue, renameLabel } from '../../../src/domain/config/labels';
import type { WorkspaceOverrides } from '../../../src/domain/model/pack';
import { demoPack } from '../../support/config';

const project = () => demoPack().entities[0]!;

describe('form layout: order, groups and fields left out', () => {
  it('arranges the fields in the order given, the others after in their delivered rank', () => {
    const arranged = arrangeFields(project(), { order: ['status', 'name'], groups: { budget: 'Money' }, hidden: ['budget', 'code'] });
    expect(arranged.map((item) => item.field.key)).toEqual(['status', 'name', 'code', 'budget']);
    expect(arranged.find((item) => item.field.key === 'budget')).toMatchObject({ group: 'Money', hidden: true, canHide: true });
    // A required field is never left out: a record could no longer be created.
    expect(arranged.find((item) => item.field.key === 'code')).toMatchObject({ hidden: false, canHide: false });
  });

  it('cleans a layout of what no longer means anything', () => {
    expect(cleanLayout(project(), { order: ['gone', 'name', 'name'], groups: { gone: 'X', budget: ' Money ', name: '' }, hidden: ['gone', 'code', 'budget'] }))
      .toEqual({ order: ['name'], groups: { budget: 'Money' }, hidden: ['budget'] });
    expect(cleanLayout(project(), undefined)).toEqual({});
    expect(isEmptyLayout(cleanLayout(project(), { order: [], hidden: ['code'] }))).toBe(true);
  });

  it('moves a field, groups it and hides it', () => {
    const moved = moveField(project(), {}, 'budget', -2);
    expect(moved.order).toEqual(['code', 'budget', 'name', 'status']);
    expect(moveField(project(), {}, 'code', -1)).toEqual({});
    expect(setFieldGroup(project(), moved, 'status', 'Follow-up').groups).toEqual({ status: 'Follow-up' });
    expect(setFieldHidden(project(), {}, 'budget', true).hidden).toEqual(['budget']);
    expect(setFieldHidden(project(), { hidden: ['budget'] }, 'budget', false)).toEqual({});
  });

  it('lays the layout of the user over the one of the workspace', () => {
    expect(mergeLayouts({ order: ['name'], hidden: ['budget'] }, undefined)).toEqual({ order: ['name'], hidden: ['budget'] });
    expect(mergeLayouts({ order: ['name'], groups: { name: 'A' }, hidden: ['budget'] }, { order: ['status'], groups: { status: 'B' }, hidden: ['status'] }))
      .toEqual({ order: ['status'], groups: { name: 'A', status: 'B' }, hidden: ['budget', 'status'] });
  });

  it('is stored in the overrides and read from the effective entity', () => {
    const pack = applyOverrides(demoPack(), { entities: { project: { formLayout: { order: ['name'], hidden: ['budget'] } } } });
    const def = pack.entities[0]!;
    expect(workspaceLayout(def)).toEqual({ order: ['name'], hidden: ['budget'] });
    const laid = withLayout(def, { ...workspaceLayout(def), groups: { status: 'State' } });
    expect(laid.def.fields.map((field) => field.key)).toEqual(['name', 'code', 'status', 'budget']);
    expect(laid.def.fields.find((field) => field.key === 'status')?.group).toBe('State');
    expect(laid.hidden).toEqual(['budget']);
    expect(workspaceLayout(demoPack().entities[0]!)).toEqual({});
  });
});

describe('labels: every name of the configuration can be changed', () => {
  it('lists the names of entities, fields, views and lists, with what the pack delivers', () => {
    const delivered = demoPack();
    const effective = applyOverrides(delivered, { entities: { project: { label: 'Dossier', customFields: [{ key: 'cf_site', label: 'Site', kind: 'text' }] } } });
    const entries = labelCatalogue(delivered, effective);
    expect(entries.find((e) => e.id === 'entity:project')).toEqual({ id: 'entity:project', kind: 'entity', owner: 'Dossier', delivered: 'Project', current: 'Dossier', changed: true });
    expect(entries.find((e) => e.id === 'field:project.name')).toMatchObject({ delivered: 'Name', current: 'Name', changed: false });
    expect(entries.find((e) => e.id === 'field:project.cf_site')).toMatchObject({ delivered: '', current: 'Site', changed: false });
    expect(entries.find((e) => e.id === 'view:gantt')).toMatchObject({ kind: 'view', current: 'Timeline' });
    expect(entries.find((e) => e.id === 'list:STATUS')).toMatchObject({ kind: 'list', current: 'Status' });
  });

  it('renames each kind of name, and brings the delivered name back with an empty text', () => {
    const delivered = demoPack();
    const overrides: WorkspaceOverrides = { entities: { project: { customFields: [{ key: 'cf_site', label: 'Site', kind: 'text' }] } } };
    const effective = () => applyOverrides(delivered, overrides);
    const rename = (id: string, text: string) => renameLabel(overrides, delivered, effective(), id, text);
    expect(rename('entity:project', ' Dossier ')).toBeNull();
    expect(rename('plural:project', 'Dossiers')).toBeNull();
    expect(rename('field:project.name', 'Intitulé')).toBeNull();
    expect(rename('field:project.cf_site', 'Lieu')).toBeNull();
    expect(rename('view:gantt', 'Planning')).toBeNull();
    expect(rename('list:STATUS', 'États')).toBeNull();
    const pack = effective();
    expect(pack.entities[0]).toMatchObject({ label: 'Dossier', labelPlural: 'Dossiers' });
    expect(pack.entities[0]!.fields.map((f) => f.label)).toEqual(['Code', 'Intitulé', 'Status', 'Budget', 'Lieu']);
    expect(pack.views.find((v) => v.id === 'gantt')?.label).toBe('Planning');
    expect(pack.lists.find((l) => l.id === 'STATUS')?.label).toBe('États');
    // Back to what the pack delivers: the override disappears.
    expect(rename('entity:project', '')).toBeNull();
    expect(rename('plural:project', 'Projects')).toBeNull();
    expect(rename('field:project.name', '')).toBeNull();
    expect(rename('view:gantt', '')).toBeNull();
    expect(rename('list:STATUS', '')).toBeNull();
    expect(overrides).toEqual({ entities: { project: { customFields: [{ key: 'cf_site', label: 'Lieu', kind: 'text' }], fields: {} } }, views: {}, lists: {} });
  });

  it('refuses a name twice in an entity, a name too long, an unnamed custom field and what does not exist', () => {
    const delivered = demoPack();
    const overrides: WorkspaceOverrides = { entities: { project: { customFields: [{ key: 'cf_site', label: 'Site', kind: 'text' }] } } };
    const effective = applyOverrides(delivered, overrides);
    expect(renameLabel(overrides, delivered, effective, 'field:project.name', 'code')).toMatchObject({ code: 'FIELD_EXISTS' });
    expect(renameLabel(overrides, delivered, effective, 'field:project.cf_site', '')).toMatchObject({ code: 'FIELD_NO_LABEL' });
    expect(renameLabel(overrides, delivered, effective, 'entity:project', 'x'.repeat(81))).toMatchObject({ code: 'LABEL_LONG' });
    expect(renameLabel(overrides, delivered, effective, 'entity:nope', 'X')).toMatchObject({ code: 'LABEL_UNKNOWN' });
    expect(renameLabel(overrides, delivered, effective, 'thing:x', 'X')).toMatchObject({ code: 'LABEL_UNKNOWN' });
  });
});

describe('configuration file: the configuration alone, as a template for another workspace', () => {
  const file: ConfigFile = {
    format: 'jalons-config', version: 1, pack: { id: 'demo', version: 1 }, exportedOn: '2026-06-01T08:00:00Z',
    overrides: { entities: { project: { label: 'Dossier' } } },
    lists: { STATUS: [{ value: 'ACTIVE', label: 'En cours', active: true, sort: 10, roles: ['open'], color: '#112233' }] },
    settings: { company: 'ACME' },
  };

  it('is written and read back the same', () => {
    expect(readConfigFile(serializeConfigFile(file))).toEqual({ ok: true, value: file });
    expect(configFileName(' ACME / Europe ')).toBe('ACME Europe.jalons-config.json');
    expect(configFileName('')).toBe('configuration.jalons-config.json');
  });

  it('says what is wrong with a file that is not one', () => {
    expect(readConfigFile('not json')).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_UNREADABLE' } });
    expect(readConfigFile('{"format":"jalons"}')).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_UNREADABLE' } });
    expect(readConfigFile(JSON.stringify({ ...file, version: 99 }))).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_NEWER' } });
    expect(readConfigFile(JSON.stringify({ ...file, overrides: null }))).toMatchObject({ ok: false, refusal: { code: 'CONFIG_FILE_UNREADABLE' } });
    // Damaged list values are left out, the rest is read.
    const read = readConfigFile(JSON.stringify({ ...file, lists: { STATUS: [{ value: 'OK' }, { label: 'no value' }, 3], BAD: 'x' } }));
    expect(read.ok && read.value.lists).toEqual({ STATUS: [{ value: 'OK' }] });
  });

  it('only fits a workspace of the same pack', () => {
    expect(configFileProblem(file, 'demo')).toBeNull();
    expect(configFileProblem(file, 'tracker')).toContain("'demo'");
  });
});
