// The entities of the workspace (architecture § 8 bis D, "maximum
// configuration"): those of the pack and those created here. An entity is
// created with its title field and its parent link, renamed in the table,
// removed with in-use protection; its fields, its form and its lists are
// arranged in the other sections like those of any entity. Each change is one
// use case: one gesture, undoable, carried by the configuration file.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { addEntity, inOneGesture, removeEntity, renameEntity } from '../../../application/config';
import { isCustomEntity } from '../../../domain/config/design';
import type { EntityDef } from '../../../domain/model/schema';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { designDeps, settled } from './design-deps';

export function EntitiesSection({ onFields }: { onFields(entity: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const version = useDataVersion();
  const [name, setName] = useState('');
  const [plural, setPlural] = useState('');
  const [title, setTitle] = useState('');
  const [parent, setParent] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on;
  const deps = designDeps(app);
  const entities = useMemo(() => ws.config.pack().entities.filter((def) => def.class !== 'system' && !def.key.startsWith('_')), [version]);
  const labelOf = (key: string | undefined): string => entities.find((def) => def.key === key)?.label ?? '';
  const parentOf = (def: EntityDef): string => (Array.isArray(def.parent) ? def.parent : def.parent ? [def.parent] : []).map((link) => labelOf(link.entity)).filter((label) => label !== '').join(', ');
  const count = (def: EntityDef): number => ws.store.table(def.key).all().length;

  const create = (): void => {
    const added = addEntity(deps, { label: name, labelPlural: plural, titleLabel: title, ...(parent ? { parent } : {}) }, app.projectEntity);
    if (!added.ok) return setProblem(app.say(added.refusal));
    setName('');
    setPlural('');
    setTitle('');
    setParent(null);
    setProblem('');
  };
  const remove = async (def: EntityDef): Promise<void> => {
    const first = removeEntity(deps, def.key);
    if (first.ok || first.refusal.code !== 'ENTITY_HAS_DATA') return void settled(app, first);
    // Decided knowingly: the records leave with their table, and Undo brings all back.
    const yes = await notifier.confirm(t('config.entity.removeAsk', { label: def.label, count: Number(first.refusal.params?.count ?? 0) }), { title: t('config.entity.removeTitle'), level: 'warning', destructive: true });
    if (yes) settled(app, removeEntity(deps, def.key, { withRecords: true }));
  };
  /** The names of one gesture (typed, pasted, filled): one history entry; a name refused leaves the others written. */
  const edit = (batch: EditBatch<EntityDef>): EditAnswer => {
    const refusals: CellRefusal[] = [];
    const write = (): void => {
      for (const cell of batch.edits) {
        const now = ws.config.entity(cell.row.key) ?? cell.row;
        const text = String(cell.value ?? '');
        const result = cell.columnId === 'plural' ? renameEntity(deps, now.key, now.label, text) : renameEntity(deps, now.key, text, now.labelPlural === now.label ? text : now.labelPlural);
        if (!result.ok) refusals.push({ rowId: cell.rowId, columnId: cell.columnId, reason: app.say(result.refusal) });
      }
    };
    inOneGesture(deps, ws.i18n.t('config.entity.renameGesture', { count: batch.edits.length }), batch.edits.length, write);
    return { refusals };
  };
  const editable = (): true | string => (locked ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : true);
  const columns: GridColumn<EntityDef>[] = [
    { id: 'label', title: t('config.entity.name'), kind: 'text', width: 220, value: (def) => def.label, editable },
    { id: 'plural', title: t('config.entity.plural'), kind: 'text', width: 220, value: (def) => def.labelPlural, editable },
    { id: 'parent', title: t('config.entity.parent'), kind: 'text', width: 180, value: parentOf },
    { id: 'origin', title: t('config.entity.origin'), kind: 'text', width: 130, value: (def) => (isCustomEntity(def) ? t('config.entity.custom') : t('config.entity.delivered')) },
    { id: 'fields', title: t('config.entity.fields'), kind: 'integer', width: 90, value: (def) => def.fields.filter((field) => field.options?.hidden !== true).length },
    { id: 'records', title: t('config.entity.records'), kind: 'integer', width: 90, value: count },
  ];
  return (
    <div class="config__stack" data-testid="config-entities">
      <p class="muted">{t('config.entity.lead')}</p>
      <DataGrid<EntityDef>
        testId="entities" label={t('config.entities')} columns={columns} rows={entities} rowId={(def) => def.key} selectable={false}
        embedded={{ maxRows: 24, status: true }} stateKey="config.entities" onEdit={locked ? undefined : edit}
        rowAttributes={(def) => ({ 'data-testid': 'entity-row', 'data-entity': def.key, 'data-custom': isCustomEntity(def) ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={84}
        rowActions={(def) => (
          <>
            <IconButton size="sm" icon="list" label={t('config.entity.toFields', { label: def.label })} data-testid="entity-fields" onClick={() => onFields(def.key)} />
            {isCustomEntity(def) ? <IconButton size="sm" icon="trash" label={t('config.entity.remove', { label: def.label })} data-testid="entity-remove" disabled={locked} onClick={() => void remove(def)} /> : null}
          </>
        )}
      />
      <form class="config__add config__add--wide" onSubmit={(event) => { event.preventDefault(); create(); }}>
        <input type="text" class="input" value={name} maxLength={60} placeholder={t('config.entity.name')} aria-label={t('config.entity.name')} aria-invalid={problem ? 'true' : undefined} disabled={locked} data-testid="entity-name" onInput={(event) => setName(event.currentTarget.value)} />
        <input type="text" class="input" value={plural} maxLength={60} placeholder={t('config.entity.plural')} aria-label={t('config.entity.plural')} disabled={locked} data-testid="entity-plural" onInput={(event) => setPlural(event.currentTarget.value)} />
        <input type="text" class="input" value={title} maxLength={60} placeholder={t('config.entity.titleField')} aria-label={t('config.entity.titleField')} disabled={locked} data-testid="entity-title" onInput={(event) => setTitle(event.currentTarget.value)} />
        <div data-testid="entity-parent">
          <Select
            label={t('config.entity.parent')} placeholder={t('config.entity.noParent')} clearable searchable disabled={locked}
            choices={entities.map((def) => ({ value: def.key, label: def.label }))} value={parent} onChange={setParent}
          />
        </div>
        <Button type="submit" variant="primary" icon="plus" disabled={locked || name.trim().length === 0} data-testid="entity-add">{t('config.entity.add')}</Button>
        {problem ? <p class="field__error" role="alert" data-testid="entity-problem">{problem}</p> : null}
      </form>
    </div>
  );
}
