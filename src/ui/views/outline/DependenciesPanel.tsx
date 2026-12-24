// The "Dependencies" tab of the drawer of a work item: what it waits for and
// what waits for it, by WBS code. A link is added by typing the code of a
// row (or picking the row) and removed with one click; the same rule as the
// cell of the grid reads it (unknown code, itself, its parent, a loop).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { writeOutlineCells } from '../../../application/outline/cells';
import { outlineModel } from '../../../application/outline/context';
import { itemLinkField, predecessorCodes, predecessorsOf, readPredecessors, successorsOf } from '../../../domain/outline/deps';
import { LINKS_COLUMN } from '../../../domain/outline/rows';
import { nodeOfRecord, type OutlineNode } from '../../../domain/outline/tree';
import { lineChain, lineOf } from '../../../domain/work/model';
import { contextOf } from '../../../application/work/context';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import type { RecordPanelProps } from '../../shell/plugins';
import { outlineUi, servicesOf } from './state';

/** The project a work item belongs to, through its line. */
function projectOf(app: App, id: string): string | undefined {
  const services = servicesOf(app);
  const ctx = contextOf(services);
  const item = ctx ? app.ws.store.table(ctx.options.item.entity).get(id) : undefined;
  const line = ctx && item ? lineOf(ctx, item) : undefined;
  return ctx && line ? lineChain(ctx, line)[0]?.rec.id : undefined;
}

/** The tab is offered for the work items of a pack that links items to items. */
export function hasDependencies(app: App, entity: string): boolean {
  const ctx = contextOf(servicesOf(app));
  return ctx !== undefined && ctx.options.item.entity === entity && itemLinkField(ctx) !== undefined;
}

export function dependencyCount(app: App, entity: string, id: string): number | undefined {
  const ctx = contextOf(servicesOf(app));
  const field = ctx ? itemLinkField(ctx) : undefined;
  const value = field ? app.ws.store.table(entity).get(id)?.[field] : undefined;
  return Array.isArray(value) && value.length > 0 ? value.length : undefined;
}

export function DependenciesPanel({ entity, id }: RecordPanelProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  useDataVersion();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');
  const services = servicesOf(app);
  const projectId = projectOf(app, id);
  const model = projectId ? outlineModel(services, projectId, undefined, outlineUi.numbering(projectId)) : undefined;
  const node = model ? nodeOfRecord(model.outline, entity, id) : undefined;
  if (!model || !node || !projectId) return <EmptyState title={t('outline.deps.none')} />;
  const { ctx, outline } = model;
  const readOnly = app.ws.store.readOnly();
  const before = predecessorsOf(ctx, outline, node);
  const after = successorsOf(ctx, outline, node);
  const def = app.ws.store.entityDef(entity)!;
  const write = (codes: string): void => {
    const read = readPredecessors(ctx, outline, node, codes);
    if (!read.ok) return setProblem(app.say(read.refusal));
    const done = writeOutlineCells(services, projectId, [{ key: node.key, column: LINKS_COLUMN, value: read.value }], { label: t('outline.gesture.links', { label: def.label }), coalesce: false });
    const refusal = !done.ok ? done.refusal : done.value.refusals[0]?.refusal;
    if (refusal) return setProblem(app.say(refusal));
    setProblem('');
    setTyped('');
  };
  const current = predecessorCodes(ctx, outline, node);
  const add = (codes: string): void => { if (codes.trim() !== '') write([current, codes].filter((part) => part !== '').join('; ')); };
  const remove = (other: OutlineNode): void => write(before.filter((candidate) => candidate !== other).map((candidate) => candidate.code).join('; '));
  const statusField = ctx.options.item.fields.status;
  const line = (other: OutlineNode, action?: JSX.Element): JSX.Element => (
    <li key={other.key} class="outline-deps__line" data-testid="dependency" data-code={other.code}>
      <span class="outline-code">{other.code}</span>
      <button type="button" class="outline-deps__title" onClick={() => app.openRecord(other.entity, other.id)}>{other.title}</button>
      <span class="outline-deps__meta">{[app.ws.lists.label(ctx.options.statusList ?? '', String(other.rec[statusField] ?? '')), String(model.rollUps.get(other.key)?.end ?? '')].filter((part) => part !== '').join(' · ')}</span>
      {action}
    </li>
  );
  const candidates = outline.nodes
    .filter((other) => other.kind === 'item' && other !== node && !before.includes(other))
    .map((other) => ({ value: other.code, label: `${other.code}  ${other.title}` }));
  return (
    <div class="outline-deps" data-testid="dependencies-panel">
      <h3 class="outline-deps__heading">{t('outline.deps.before', { count: before.length })}</h3>
      {before.length === 0 ? <p class="outline-deps__empty">{t('outline.deps.noneBefore')}</p> : (
        <ul class="outline-deps__list">
          {before.map((other) => line(other, readOnly.on ? undefined : <IconButton size="sm" icon="close" label={t('outline.deps.remove', { title: other.title })} onClick={() => remove(other)} data-testid="dependency-remove" />))}
        </ul>
      )}
      {readOnly.on ? null : (
        <div class="outline-deps__add">
          <input
            class="input" value={typed} placeholder={t('outline.deps.placeholder')} aria-label={t('outline.deps.placeholder')} data-testid="dependency-input"
            onInput={(event) => { setTyped(event.currentTarget.value); setProblem(''); }}
            onKeyDown={(event) => { if (event.key === 'Enter') add(typed); }}
          />
          <Button size="sm" variant="secondary" onClick={() => add(typed)} data-testid="dependency-add">{t('common.add')}</Button>
          <div class="outline-deps__pick">
            <Select label={t('outline.deps.pick')} placeholder={t('outline.deps.pick')} choices={candidates} value={null} onChange={(code) => { if (code) add(code); }} searchable />
          </div>
        </div>
      )}
      {problem ? <p class="field__error" role="alert" data-testid="dependency-problem">{problem}</p> : null}
      <h3 class="outline-deps__heading">{t('outline.deps.after', { count: after.length })}</h3>
      {after.length === 0 ? <p class="outline-deps__empty">{t('outline.deps.noneAfter')}</p> : <ul class="outline-deps__list">{after.map((other) => line(other))}</ul>}
    </div>
  );
}
