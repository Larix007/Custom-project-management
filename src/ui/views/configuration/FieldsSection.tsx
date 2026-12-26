// The fields a workspace adds to an entity (architecture § 8 bis A): added,
// renamed, removed - the number of records that hold a value is said before a
// field goes, and its values go with it only when asked. Each change is one
// use case of the configuration service: one gesture, undoable.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { CUSTOM_FIELD_KINDS, fieldUsage } from '../../../domain/config/usage';
import type { FieldDef, FieldKind } from '../../../domain/model/schema';
import { Button, IconButton } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { Toggle } from '../../kit/Segmented';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { nounOf } from '../../../domain/records';

interface Draft {
  key?: string;
  label: string;
  kind: FieldKind;
  list: string;
  ref: string;
  required: boolean;
  help: string;
}

const EMPTY: Draft = { label: '', kind: 'text', list: '', ref: '', required: false, help: '' };

const KIND_TEXTS: Record<string, string> = {
  text: 'kind.text', longtext: 'kind.longtext', integer: 'kind.integer', number: 'kind.number', money: 'kind.money', percent: 'kind.percent',
  date: 'kind.date', bool: 'kind.bool', list: 'kind.list', multilist: 'kind.multilist', ref: 'kind.ref',
};

export function FieldsSection({ item, onItem }: { item?: string; onItem(id: string): void }): JSX.Element | null {
  const app = useApp();
  const { t, ws, notifier } = app;
  useDataVersion();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<FieldDef | null>(null);
  const [purge, setPurge] = useState(false);
  const [problem, setProblem] = useState('');
  const pack = ws.config.pack();
  const def = pack.entities.find((entity) => entity.key === item) ?? pack.entities[0];
  if (!def) return null;
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : undefined;
  const custom = def.fields.filter((field) => field.custom === true);
  const kindName = (kind: string): string => (KIND_TEXTS[kind] ? t(KIND_TEXTS[kind]) : kind);
  const kinds = CUSTOM_FIELD_KINDS.map((kind) => ({ value: kind as string, label: kindName(kind) }));

  const save = (): void => {
    if (!draft) return;
    const field: Omit<FieldDef, 'key'> = {
      label: draft.label, kind: draft.kind, required: draft.required || undefined, help: draft.help.trim() || undefined,
      list: draft.kind === 'list' || draft.kind === 'multilist' ? draft.list : undefined,
      ref: draft.kind === 'ref' ? draft.ref : undefined,
    };
    const result = draft.key ? ws.config.editCustomField(def.key, draft.key, field) : ws.config.addCustomField(def.key, { ...field, key: '' });
    if (!result.ok) {
      setProblem(app.say(result.refusal));
      return;
    }
    notifier.note(t(draft.key ? 'config.fieldEdited' : 'config.fieldAdded', { field: result.value.label, entity: def.label }));
    setDraft(null);
  };
  const usage = removing ? fieldUsage(ws.store, def.key, removing.key) : null;
  const edit = (field: FieldDef): void => {
    setProblem('');
    setDraft({ key: field.key, label: field.label, kind: field.kind, list: field.list ?? '', ref: field.ref ?? '', required: field.required === true, help: field.help ?? '' });
  };
  const columns: GridColumn<FieldDef>[] = [
    { id: 'name', title: t('config.fieldName'), kind: 'text', width: 260, value: (field) => `${field.label}${field.required ? ' *' : ''}` },
    { id: 'kind', title: t('config.kind'), kind: 'text', width: 240, value: (field) => `${kindName(field.kind)}${field.list ? ` — ${pack.lists.find((list) => list.id === field.list)?.label ?? field.list}` : ''}` },
    {
      id: 'used', title: t('config.usedBy'), kind: 'integer', width: 200, value: (field) => fieldUsage(ws.store, def.key, field.key).records,
      text: (field) => { const used = fieldUsage(ws.store, def.key, field.key); return t('config.usage', { count: used.records, total: used.total }); },
      render: (_field, text) => <span data-testid="field-usage">{text}</span>,
    },
  ];

  return (
    <div class="config__split" data-testid="config-fields">
      <div class="config__pick">
        <Select
          label={t('config.entity')} choices={pack.entities.map((entity) => ({ value: entity.key, label: entity.labelPlural }))} value={def.key}
          onChange={(next) => next && onItem(next)} searchable
        />
        <Button variant="primary" icon="plus" disabled={locked ?? false} onClick={() => { setProblem(''); setDraft({ ...EMPTY }); }} data-testid="field-add">{t('config.addField')}</Button>
      </div>
      {/* The fields added are a table like another (§ 8 bis B): sorted, filtered, searched, copied, exported; a field is edited in its dialog. */}
      <div data-testid="custom-fields" data-entity={def.key}>
        <DataGrid<FieldDef>
          key={def.key} testId="custom-fields-grid" label={t('config.fieldName')} columns={columns} rows={custom} rowId={(field) => field.key} selectable={false}
          embedded={{ maxRows: 14 }} stateKey="config.fields" features={{ fill: false }} emptyText={t('config.noCustomField', { entity: def.label })}
          rowAttributes={(field) => ({ 'data-testid': 'custom-field', 'data-field': field.key })} onOpenRow={locked === undefined ? edit : undefined}
          rowActionsShown="always" rowActionsWidth={76}
          rowActions={(field) => (
            <>
              <IconButton size="sm" icon="edit" label={t('config.editField', { field: field.label })} disabled={locked ?? false} data-testid="field-edit" onClick={() => edit(field)} />
              <IconButton
                size="sm" icon="trash" label={t('config.removeField', { field: field.label })} disabled={locked ?? false} data-testid="field-remove"
                onClick={() => { setPurge(false); setRemoving(field); }}
              />
            </>
          )}
        />
      </div>
      <p class="muted">{t('config.deliveredFields', { count: def.fields.length - custom.length })}</p>

      {draft ? (
        <Dialog
          title={draft.key ? t('config.editField', { field: draft.label }) : t('config.addField')} onClose={() => setDraft(null)} testId="field-dialog"
          footer={(
            <>
              <Button onClick={() => setDraft(null)}>{t('kit.cancel')}</Button>
              <Button variant="primary" onClick={save} data-testid="field-save" data-autofocus>{t('form.save')}</Button>
            </>
          )}
        >
          <div class="config__form">
            {problem ? <p class="field__error" role="alert" data-testid="field-problem">{problem}</p> : null}
            <label class="config__field">
              <span>{t('config.fieldName')}</span>
              <input type="text" class="input" value={draft.label} maxLength={80} data-testid="field-label" onInput={(event) => setDraft({ ...draft, label: event.currentTarget.value })} />
            </label>
            <div class="config__field">
              <span>{t('config.kind')}</span>
              <Select label={t('config.kind')} choices={kinds} value={draft.kind} onChange={(next) => next && setDraft({ ...draft, kind: next as FieldKind })} />
            </div>
            {draft.kind === 'list' || draft.kind === 'multilist' ? (
              <div class="config__field">
                <span>{t('config.list')}</span>
                <Select label={t('config.list')} choices={pack.lists.map((list) => ({ value: list.id, label: list.label }))} value={draft.list || null} onChange={(next) => setDraft({ ...draft, list: next ?? '' })} searchable />
              </div>
            ) : null}
            {draft.kind === 'ref' ? (
              <div class="config__field">
                <span>{t('config.refersTo')}</span>
                <Select label={t('config.refersTo')} choices={pack.entities.map((entity) => ({ value: entity.key, label: entity.label }))} value={draft.ref || null} onChange={(next) => setDraft({ ...draft, ref: next ?? '' })} searchable />
              </div>
            ) : null}
            <Toggle checked={draft.required} label={t('config.required')} onChange={(required) => setDraft({ ...draft, required })} />
            <label class="config__field">
              <span>{t('config.help')}</span>
              <input type="text" class="input" value={draft.help} maxLength={200} onInput={(event) => setDraft({ ...draft, help: event.currentTarget.value })} />
            </label>
          </div>
        </Dialog>
      ) : null}

      {removing && usage ? (
        <Dialog
          title={t('config.removeField', { field: removing.label })} level="warning" onClose={() => setRemoving(null)} testId="field-remove-dialog"
          footer={(
            <>
              <Button onClick={() => setRemoving(null)} data-autofocus>{t('kit.cancel')}</Button>
              <Button
                variant="danger" data-testid="field-remove-ok"
                onClick={() => {
                  const result = ws.config.removeCustomField(def.key, removing.key, { purge });
                  if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
                  else notifier.note(t('config.fieldRemoved', { field: removing.label }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
                  setRemoving(null);
                }}
              >
                {t('config.remove')}
              </Button>
            </>
          )}
        >
          <p data-testid="field-impact">{t('config.removeImpact', { count: usage.records, total: usage.total, entity: nounOf(def.labelPlural) })}</p>
          {usage.deleted > 0 ? <p class="muted">{t('config.removeImpactBin', { count: usage.deleted })}</p> : null}
          {usage.records > 0 ? <Toggle checked={purge} label={t('config.purge')} onChange={setPurge} /> : null}
          <p class="muted">{purge ? t('config.purgeText') : t('config.keepText')}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
