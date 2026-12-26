// The editor of the import profiles (F-IMP-02): the profiles the pack
// delivers and those of the user; a form for a profile that writes one record
// per row (table, columns, accepted headers, key, what may be cleared), the
// whole profile as JSON for the others. Saving is one undoable gesture.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { EMPTY_FORM, formOf, parseProfile, profileOf, type FormColumn, type ProfileForm } from '../../../application/imports/profile-form';
import { importProfiles, isDeliveredProfile, isEditedProfile, removeProfile, saveProfile } from '../../../application/imports/profiles';
import type { ColumnRead, ImportChoices, ImportProfileSpec } from '../../../domain/imports';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { checkColumn, choiceColumn, DataGrid, type EditBatch, type GridColumn } from '../../kit/grid';
import { useApp, useDataVersion } from '../../shell/app-context';
import { servicesOf } from './state';

const READS: ColumnRead[] = ['entry', 'text', 'code', 'date', 'quantity'];
const CHOICES: (keyof ImportChoices)[] = ['create', 'fill', 'replace', 'clear'];
const NEW = '\u0000new';
const BLANK_COLUMN: FormColumn = { key: '', label: '', synonyms: '', field: '', isKey: false, required: false, clearable: false, read: 'entry' };
const value = (event: Event): string => (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
type ColumnRow = FormColumn & { index: number };

export function ProfileEditor({ onClose, onRun }: { onClose(): void; onRun(profileId: string): void }): JSX.Element {
  const app = useApp();
  useDataVersion();
  const services = servicesOf(app);
  const profiles = importProfiles(app.ws.config);
  const entities = app.ws.config.pack().entities.filter((entity) => entity.class !== 'system');
  const [selected, setSelected] = useState<string>(profiles[0]?.id ?? NEW);
  const [form, setForm] = useState<ProfileForm | null>(() => (profiles[0] ? formOf(profiles[0]) : { ...EMPTY_FORM, entity: entities[0]?.key ?? '' }));
  const [json, setJson] = useState<string>(() => (profiles[0] ? JSON.stringify(profiles[0], null, 2) : ''));
  const [asJson, setAsJson] = useState<boolean>(() => profiles[0] !== undefined && formOf(profiles[0]) === null);
  const current = profiles.find((profile) => profile.id === selected);

  const open = (profile: ImportProfileSpec | null): void => {
    setSelected(profile?.id ?? NEW);
    const next = profile ? formOf(profile) : { ...EMPTY_FORM, entity: entities[0]?.key ?? '' };
    setForm(next);
    setJson(profile ? JSON.stringify(profile, null, 2) : '');
    setAsJson(next === null);
  };
  const entityLabel = (key: string): string => app.ws.config.entity(key)?.label ?? key;
  const built = (): ImportProfileSpec | null => {
    if (!asJson && form) return profileOf(form, entityLabel(form.entity), current && formOf(current) ? current : undefined);
    const parsed = parseProfile(json);
    if (typeof parsed === 'string') { app.notifier.note(app.t('imports.problem.PROFILE_JSON', { problem: parsed }), { level: 'warning' }); return null; }
    return parsed;
  };
  const save = (): void => {
    const profile = built();
    if (!profile) return;
    const saved = saveProfile(services, profile);
    if (!saved.ok) { app.notifier.note(app.say(saved.refusal), { level: 'warning' }); return; }
    app.notifier.note(app.t('imports.profiles.saved'));
    open(profile);
  };
  const remove = (): void => {
    if (!current) return;
    const removed = removeProfile(services, current.id);
    if (!removed.ok) { app.notifier.note(app.say(removed.refusal), { level: 'warning' }); return; }
    app.notifier.note(app.t('imports.profiles.removed'));
    open(importProfiles(app.ws.config).find((profile) => profile.id === current.id) ?? importProfiles(app.ws.config)[0] ?? null);
  };
  const duplicate = (): void => {
    if (!current) return;
    const ids = new Set(profiles.map((profile) => profile.id));
    let n = 2;
    while (ids.has(`${current.id}-${n}`)) n += 1;
    const copy = { ...current, id: `${current.id}-${n}`, label: `${current.label} (${n})` };
    setSelected(NEW);
    setForm(formOf(copy));
    setJson(JSON.stringify(copy, null, 2));
    setAsJson(formOf(copy) === null);
  };
  /** One gesture of the grid (a cell typed, a block pasted, a fill) changes the columns of the form at once. */
  const editColumns = (batch: EditBatch<ColumnRow>): void => {
    if (!form) return;
    const columns = form.columns.map((column) => ({ ...column }));
    for (const edit of batch.edits) {
      const column = columns[Number(edit.rowId)];
      // A column is always read some way: an emptied cell keeps the way it had.
      if (column && !(edit.columnId === 'read' && edit.value === '')) (column as unknown as Record<string, unknown>)[edit.columnId] = edit.value;
    }
    setForm({ ...form, columns });
  };
  const toggleJson = (): void => {
    if (!asJson && form) setJson(JSON.stringify(profileOf(form, entityLabel(form.entity), current && formOf(current) ? current : undefined), null, 2));
    if (asJson) {
      const parsed = parseProfile(json);
      const next = typeof parsed === 'string' ? null : formOf(parsed);
      if (!next) { app.notifier.note(app.t('imports.profiles.multi'), { level: 'warning' }); return; }
      setForm(next);
    }
    setAsJson(!asJson);
  };
  const fields = form ? (app.ws.config.entity(form.entity)?.fields ?? []).filter((field) => !field.readOnly && field.derived === undefined) : [];
  const badge = (profile: ImportProfileSpec): string => app.t(!isDeliveredProfile(app.ws.config, profile.id) ? 'imports.profiles.own' : isEditedProfile(app.ws.config, profile.id) ? 'imports.profiles.edited' : 'imports.profiles.delivered');

  const reads = READS.map((read) => ({ value: read, label: app.t(`imports.read.${read}`) }));
  const fieldChoices = fields.map((field) => ({ value: field.key, label: field.label }));
  const typedColumn = (id: 'label' | 'synonyms', width: number): GridColumn<ColumnRow> =>
    ({ id, title: app.t(`imports.profiles.col.${id}`), kind: 'text', width, editable: true, value: (row) => row[id], parse: (typed) => ({ ok: true, value: typed }) });
  const ticked = (id: 'isKey' | 'required' | 'clearable', title: string, editable?: (row: ColumnRow) => boolean): GridColumn<ColumnRow> =>
    checkColumn<ColumnRow>({ id, title: app.t(`imports.profiles.col.${title}`), value: (row) => row[id], editable }, app.t);
  const columns: GridColumn<ColumnRow>[] = [
    typedColumn('label', 180), typedColumn('synonyms', 200),
    choiceColumn<ColumnRow>({ id: 'field', title: app.t('imports.profiles.col.field'), width: 180, choices: () => fieldChoices, value: (row) => row.field }, app.t),
    // The key of a row is never cleared by an import.
    ticked('isKey', 'key'), ticked('required', 'required'), ticked('clearable', 'clearable', (row) => !row.isKey),
    choiceColumn<ColumnRow>({ id: 'read', title: app.t('imports.profiles.col.read'), width: 130, choices: () => reads, value: (row) => row.read }, app.t),
  ];

  const footer = (
    <>
      <Button onClick={onClose}>{app.t('imports.close')}</Button>
      {current && <Button onClick={() => onRun(current.id)}>{app.t('imports.command.open')}</Button>}
      {current && <Button onClick={duplicate}><span data-testid="import-profile-duplicate">{app.t('imports.profiles.duplicate')}</span></Button>}
      {current && <Button variant="danger" onClick={remove}><span data-testid="import-profile-remove">{app.t(isDeliveredProfile(app.ws.config, current.id) && isEditedProfile(app.ws.config, current.id) ? 'imports.profiles.reset' : 'imports.profiles.remove')}</span></Button>}
      <Button variant="primary" onClick={save}><span data-testid="import-profile-save">{app.t('imports.profiles.save')}</span></Button>
    </>
  );

  return (
    <Dialog title={app.t('imports.profiles.title')} onClose={onClose} wide testId="import-profiles" footer={footer}>
      <div class="imports__editor">
        <div class="imports__list" data-testid="import-profile-list">
          {profiles.map((profile) => (
            <Button key={profile.id} size="sm" pressed={profile.id === selected} onClick={() => open(profile)}>{profile.label} <span class="imports__muted">· {badge(profile)}</span></Button>
          ))}
          <Button size="sm" icon="plus" pressed={selected === NEW} onClick={() => open(null)}><span data-testid="import-profile-new">{app.t('imports.profiles.new')}</span></Button>
        </div>
        <div class="stack">
          <div><Button size="sm" onClick={toggleJson}><span data-testid="import-profile-mode">{app.t(asJson ? 'imports.profiles.form' : 'imports.profiles.advanced')}</span></Button></div>
          {asJson && (
            <>
              {current && formOf(current) === null && <p class="imports__muted">{app.t('imports.profiles.multi')}</p>}
              <textarea class="input imports__json" value={json} data-testid="import-profile-json" onInput={(event) => setJson(value(event))} />
            </>
          )}
          {!asJson && form && (
            <>
              <label class="field__label">{app.t('imports.profiles.id')}{' '}
                <input class="input" type="text" value={form.id} disabled={selected !== NEW} data-testid="import-profile-id" onInput={(event) => setForm({ ...form, id: value(event) })} />
              </label>
              <label class="field__label">{app.t('imports.profiles.label')}{' '}
                <input class="input" type="text" value={form.label} data-testid="import-profile-label" onInput={(event) => setForm({ ...form, label: value(event) })} />
              </label>
              <label class="field__label">{app.t('imports.profiles.description')}{' '}
                <input class="input" type="text" value={form.description} onInput={(event) => setForm({ ...form, description: value(event) })} />
              </label>
              <label class="field__label">{app.t('imports.profiles.entity')}{' '}
                <select class="input" value={form.entity} data-testid="import-profile-entity" onChange={(event) => setForm({ ...form, entity: value(event) })}>
                  {entities.map((entity) => <option key={entity.key} value={entity.key}>{entityLabel(entity.key)}</option>)}
                </select>
              </label>
              <p class="imports__muted">{app.t('imports.profiles.keyHint')}</p>
              {/* F-IMP-02: the columns of a profile are a table like another (principle B): typed, pasted from a sheet, filled down; saved with the profile. */}
              <DataGrid<ColumnRow>
                testId="import-profile-columns" label={app.t('imports.profiles.columns')} columns={columns} rows={form.columns.map((column, index) => ({ ...column, index }))}
                rowId={(row) => String(row.index)} selectable={false} embedded={{ maxRows: 10 }} stateKey="imports.profile.columns" sortable={false} filterable={false} features={{ group: false }}
                onEdit={editColumns} rowActionsShown="always" rowActionsWidth={48}
                rowActions={(row) => <Button size="sm" variant="ghost" aria-label={app.t('imports.profiles.removeColumn')} title={app.t('imports.profiles.removeColumn')} onClick={() => setForm({ ...form, columns: form.columns.filter((_, at) => at !== row.index) })}>×</Button>}
              />
              <div><Button size="sm" icon="plus" onClick={() => setForm({ ...form, columns: [...form.columns, { ...BLANK_COLUMN }] })}><span data-testid="import-col-add">{app.t('imports.profiles.addColumn')}</span></Button></div>
              <fieldset>
                <legend>{app.t('imports.profiles.policy')}</legend>
                {CHOICES.map((key) => (
                  <label key={key} style={{ marginRight: '12px' }}>
                    <input type="checkbox" checked={form.choices[key]} onChange={(event) => setForm({ ...form, choices: { ...form.choices, [key]: checked(event) } })} />{' '}{app.t(`imports.msg.CHOICE_${key.toUpperCase()}`)}
                  </label>
                ))}
              </fieldset>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
