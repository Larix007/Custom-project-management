// The views and project tabs of the workspace (architecture § 8 bis D,
// "maximum configuration"): a view of any kind a feature registered — grid,
// tree, matrix, Gantt, board, agenda, report… — is created here with what it
// shows, renamed in the table, moved, removed; a delivered view comes back as
// delivered; its options are typed values, checked against what its kind
// declares. Each change is one use case: one gesture, undoable.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { addView, inOneGesture, moveViewBy, removeView, restoreDeliveredView, saveView } from '../../../application/config';
import { orderedViews, viewOrigin } from '../../../domain/config/design';
import { optionProblem, specOf, type OptionWorld } from '../../../domain/config/option-schema';
import { readOption, type OptionKind } from '../../../domain/config/options';
import type { ViewDef } from '../../../domain/model/schema';
import { Button, IconButton } from '../../kit/Button';
import { DataGrid, readCheck, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
import { Segmented } from '../../kit/Segmented';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { designDeps, settled } from './design-deps';

type Scope = 'project' | 'workspace';
interface OptionLine { key: string; value: boolean | number | string; kind: OptionKind }

const kindOf = (value: unknown): OptionKind | undefined => (typeof value === 'boolean' ? 'bool' : typeof value === 'number' ? 'number' : typeof value === 'string' ? 'text' : undefined);

export function ViewsSection({ item, onItem }: { item?: string; onItem(id: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const [scope, setScope] = useState<Scope>('project');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<string | null>(null);
  const [entity, setEntity] = useState<string | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [optionKey, setOptionKey] = useState('');
  const [optionKind, setOptionKind] = useState<OptionKind>('text');
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on;
  const deps = designDeps(app);
  const pack = ws.config.pack();
  const delivered = ws.config.delivered();
  const kinds = app.plugins.views.ids();
  const views = useMemo(() => orderedViews(pack, scope), [version, scope]);
  const removed = delivered.views.filter((view) => (ws.config.overrides().removedViews ?? []).includes(view.id) && (view.scope ?? 'project') === scope);
  const selected = views.find((view) => view.id === item);
  const entities = pack.entities.filter((def) => def.class !== 'system' && !def.key.startsWith('_'));
  const world: OptionWorld = { entities: pack.entities.map((def) => def.key), lists: pack.lists.map((list) => list.id), settings: pack.settings.map((setting) => setting.key), views: pack.views.map((view) => view.id) };
  const originOf = (view: ViewDef): string => t(`config.view.origin.${viewOrigin(delivered, ws.config.overrides(), view.id)}`);

  const create = (): void => {
    const added = addView(deps, { label: name, kind: kind ?? '', scope, ...(entity ? { entity } : {}), ...(level ? { level } : {}) }, kinds);
    if (!added.ok) return setProblem(app.say(added.refusal));
    setName('');
    setProblem('');
    onItem(added.value.id);
  };
  /** The names of one gesture: one history entry; a name refused leaves the others written. */
  const rename = (batch: EditBatch<ViewDef>): EditAnswer => {
    const refusals: CellRefusal[] = [];
    const write = (): void => {
      for (const cell of batch.edits) {
        const result = saveView(deps, { ...(ws.config.pack().views.find((view) => view.id === cell.row.id) ?? cell.row), label: String(cell.value ?? '') }, kinds);
        if (!result.ok) refusals.push({ rowId: cell.rowId, columnId: cell.columnId, reason: app.say(result.refusal) });
      }
    };
    inOneGesture(deps, ws.i18n.t('config.view.renameGesture', { count: batch.edits.length }), batch.edits.length, write);
    return { refusals };
  };
  const editable = (): true | string => (locked ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : true);
  const columns: GridColumn<ViewDef>[] = [
    { id: 'label', title: t('config.view.name'), kind: 'text', width: 240, value: (view) => view.label, editable },
    { id: 'kind', title: t('config.view.kind'), kind: 'text', width: 120, value: (view) => view.kind },
    { id: 'entity', title: t('config.view.entity'), kind: 'text', width: 180, value: (view) => entities.find((def) => def.key === view.entity)?.labelPlural ?? '' },
    { id: 'origin', title: t('config.view.origin'), kind: 'text', width: 150, value: originOf },
  ];

  // The options of the selected view: typed values, checked against what its kind declares.
  const options: OptionLine[] = Object.entries(selected?.options ?? {}).flatMap(([key, value]) => {
    const valueKind = kindOf(value);
    return valueKind ? [{ key, value: value as boolean | number | string, kind: valueKind }] : [];
  });
  const schema = selected ? app.plugins.optionSchemas.get(`view.${selected.kind}`)?.specs : undefined;
  const writeOption = (key: string, value: boolean | number | string | undefined): string | undefined => {
    if (!selected) return undefined;
    if (value !== undefined) {
      const refusal = optionProblem(specOf(schema, [key], value), value, world, key);
      if (refusal) return app.say(refusal);
    }
    const next: Record<string, unknown> = { ...selected.options };
    if (value === undefined) delete next[key];
    else next[key] = value;
    const { options: _former, ...rest } = selected;
    const result = saveView(deps, Object.keys(next).length > 0 ? { ...rest, options: next } : rest, kinds);
    return result.ok ? undefined : app.say(result.refusal);
  };
  const editOption = (batch: EditBatch<OptionLine>): EditAnswer => {
    const refusals: CellRefusal[] = [];
    for (const cell of batch.edits) {
      const reason = writeOption(cell.row.key, cell.value as boolean | number | string);
      if (reason) refusals.push({ rowId: cell.rowId, columnId: cell.columnId, reason });
    }
    return { refusals };
  };
  const optionColumns: GridColumn<OptionLine>[] = [
    { id: 'key', title: t('config.view.optionKey'), kind: 'text', width: 240, value: (line) => specOf(schema, [line.key], line.value).label[app.locale] },
    {
      id: 'value', title: t('config.view.optionValue'), kind: 'text', width: 260, value: (line) => line.value, text: (line) => (typeof line.value === 'boolean' ? t(line.value ? 'kit.yes' : 'kit.no') : String(line.value)), editable,
      parse: (typed, line) => {
        if (line.kind === 'bool') return readCheck(typed, t);
        const value = readOption(line.kind, typed);
        return value === undefined ? { ok: false, problem: t('config.optionBad', { name: line.key }) } : { ok: true, value };
      },
    },
  ];
  const addOption = (): void => {
    const key = optionKey.trim();
    if (key.length === 0 || !selected) return;
    const reason = writeOption(key, optionKind === 'bool' ? false : optionKind === 'number' ? 0 : '');
    if (reason) app.notifier.note(reason, { level: 'warning' });
    else setOptionKey('');
  };

  return (
    <div class="config__stack" data-testid="config-views">
      <p class="muted">{t('config.view.lead')}</p>
      <Segmented<Scope>
        label={t('config.view.scope')} value={scope} onChange={setScope}
        options={[{ value: 'project', label: t('config.view.scope.project') }, { value: 'workspace', label: t('config.view.scope.workspace') }]}
      />
      <DataGrid<ViewDef>
        key={scope} testId="views" label={t('config.views')} columns={columns} rows={views} rowId={(view) => view.id} selectable={false}
        embedded={{ maxRows: 24, status: true }} stateKey="config.views" onEdit={locked ? undefined : rename} sortable={false}
        rowAttributes={(view) => ({ 'data-testid': 'view-row', 'data-view': view.id, 'data-kind': view.kind, 'data-selected': view.id === item ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={164}
        rowActions={(view) => {
          const index = views.indexOf(view);
          const origin = viewOrigin(delivered, ws.config.overrides(), view.id);
          return (
            <>
              <IconButton size="sm" icon="settings" label={t('config.view.options', { label: view.label })} data-testid="view-options" onClick={() => onItem(view.id)} />
              <IconButton size="sm" icon="arrowUp" label={t('config.view.up', { label: view.label })} data-testid="view-up" disabled={locked || index === 0} onClick={() => settled(app, moveViewBy(deps, view.id, -1))} />
              <IconButton size="sm" icon="arrowDown" label={t('config.view.down', { label: view.label })} data-testid="view-down" disabled={locked || index === views.length - 1} onClick={() => settled(app, moveViewBy(deps, view.id, 1))} />
              {origin === 'changed' ? <IconButton size="sm" icon="restore" label={t('config.view.restore', { label: view.label })} data-testid="view-restore" disabled={locked} onClick={() => settled(app, restoreDeliveredView(deps, view.id))} /> : null}
              <IconButton size="sm" icon="trash" label={t('config.view.remove', { label: view.label })} data-testid="view-remove" disabled={locked} onClick={() => settled(app, removeView(deps, view.id))} />
            </>
          );
        }}
      />
      {removed.length > 0 ? (
        <p class="muted" data-testid="views-removed">
          {t('config.view.removed')}{' : '}
          {removed.map((view) => (
            <Button key={view.id} size="sm" icon="restore" disabled={locked} data-testid="view-bring-back" onClick={() => settled(app, restoreDeliveredView(deps, view.id))}>{view.label}</Button>
          ))}
        </p>
      ) : null}
      <form class="config__add config__add--wide" onSubmit={(event) => { event.preventDefault(); create(); }}>
        <input type="text" class="input" value={name} maxLength={60} placeholder={t('config.view.name')} aria-label={t('config.view.name')} aria-invalid={problem ? 'true' : undefined} disabled={locked} data-testid="view-name" onInput={(event) => setName(event.currentTarget.value)} />
        <div data-testid="view-kind"><Select label={t('config.view.kind')} placeholder={t('config.view.kind')} disabled={locked} required choices={kinds.map((id) => ({ value: id, label: id }))} value={kind} onChange={setKind} /></div>
        <div data-testid="view-entity"><Select label={t('config.view.entity')} placeholder={t('config.view.entity')} disabled={locked} clearable searchable choices={entities.map((def) => ({ value: def.key, label: def.labelPlural }))} value={entity} onChange={setEntity} /></div>
        {pack.levels.length > 0 ? <div data-testid="view-level"><Select label={t('config.view.level')} placeholder={t('config.view.level')} disabled={locked} clearable choices={pack.levels.map((def) => ({ value: def.key, label: def.label }))} value={level} onChange={setLevel} /></div> : null}
        <Button type="submit" variant="primary" icon="plus" disabled={locked || name.trim().length === 0 || kind === null} data-testid="view-add">{t('config.view.add')}</Button>
        {problem ? <p class="field__error" role="alert" data-testid="view-problem">{problem}</p> : null}
      </form>
      {selected ? (
        <section class="config__stack" aria-label={t('config.view.options', { label: selected.label })} data-testid="view-option-editor" data-view={selected.id}>
          <h2 class="config__subtitle">{t('config.view.options', { label: selected.label })}</h2>
          <DataGrid<OptionLine>
            key={selected.id} testId="view-option-values" label={t('config.view.options', { label: selected.label })} columns={optionColumns} rows={options} rowId={(line) => line.key} selectable={false}
            embedded={{ maxRows: 10 }} stateKey="config.viewOptions" onEdit={locked ? undefined : editOption} emptyText={t('config.view.noOptions')}
            rowAttributes={(line) => ({ 'data-testid': 'view-option', 'data-option': line.key })}
            rowActionsShown="always" rowActionsWidth={44}
            rowActions={(line) => <IconButton size="sm" icon="trash" label={t('config.view.optionRemove', { name: line.key })} data-testid="view-option-remove" disabled={locked} onClick={() => void writeOption(line.key, undefined)} />}
          />
          <form class="config__add" onSubmit={(event) => { event.preventDefault(); addOption(); }}>
            <input type="text" class="input" value={optionKey} maxLength={60} placeholder={t('config.view.optionKey')} aria-label={t('config.view.optionKey')} disabled={locked} data-testid="view-option-key" onInput={(event) => setOptionKey(event.currentTarget.value)} />
            <select class="input input--sm" value={optionKind} disabled={locked} aria-label={t('config.view.kind')} data-testid="view-option-kind" onChange={(event) => setOptionKind(event.currentTarget.value as OptionKind)}>
              {(['text', 'number', 'bool'] as const).map((id) => <option key={id} value={id}>{t(`config.view.optionKind.${id}`)}</option>)}
            </select>
            <Button type="submit" icon="plus" disabled={locked || optionKey.trim().length === 0} data-testid="view-option-add">{t('config.view.optionAdd')}</Button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
