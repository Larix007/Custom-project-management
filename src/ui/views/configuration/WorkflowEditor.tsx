// The workflow of a value list (architecture § 8 bis D): which value may
// follow which, and where each value is in use. "May become" is typed or
// pasted in the table (names separated by commas; empty: any value; "-":
// none, the value is final) or ticked in a window. The store applies it to
// every write — form, grid, paste, import. One gesture per change, undoable.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { inOneGesture, setTransitions } from '../../../application/config';
import { allowedAfter, listUsage, transitionsOf } from '../../../domain/lists/workflow';
import type { ListValue } from '../../../domain/model/reading';
import type { ListDef } from '../../../domain/model/schema';
import { foldText } from '../../../domain/records/listing';
import { listKey } from '../../../domain/util/text';
import { Button, IconButton } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn, type GridEntry } from '../../kit/grid';
import { useApp, useDataVersion } from '../../shell/app-context';
import { designDeps, settled } from './design-deps';

const FINAL = '-';

export function WorkflowEditor({ def, values }: { def: ListDef; values: readonly ListValue[] }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  const [open, setOpen] = useState<string | null>(null);
  const deps = designDeps(app);
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : def.locked ? t('config.listLocked') : undefined;
  const transitions = transitionsOf(def);
  const usage = useMemo(() => listUsage(ws.store, ws.config.pack().entities, def.id), [version, def.id]);
  if (values.length === 0) return null;
  const nameOf = (value: string): string => values.find((item) => listKey(item.value) === listKey(value))?.value ?? value;
  const text = (row: ListValue): string => {
    const allowed = allowedAfter(transitions, row.value);
    return allowed === undefined ? t('config.workflow.any') : allowed.length === 0 ? t('config.workflow.final') : allowed.map(nameOf).join(', ');
  };
  /** What is typed or pasted: the names or the labels of the values, separated by commas. */
  const read = (typed: string): GridEntry => {
    const clean = typed.trim();
    if (clean === '' || clean === '*' || foldText(clean) === foldText(t('config.workflow.any'))) return { ok: true, value: null };
    if (clean === FINAL || foldText(clean) === foldText(t('config.workflow.final'))) return { ok: true, value: [] };
    const allowed: string[] = [];
    for (const part of clean.split(/[,;]/).map((item) => item.trim()).filter((item) => item !== '')) {
      const found = values.find((item) => listKey(item.value) === listKey(part) || foldText(item.label ?? '') === foldText(part));
      if (!found) return { ok: false, problem: app.say({ code: 'LIST_TRANSITION_UNKNOWN', message: `${def.label}: '${part}' is not a value of the list.`, params: { list: def.label, value: part } }) };
      if (!allowed.includes(found.value)) allowed.push(found.value);
    }
    return { ok: true, value: allowed };
  };
  const edit = (batch: EditBatch<ListValue>): EditAnswer => {
    const refusals: CellRefusal[] = [];
    const write = (): void => {
      for (const cell of batch.edits) {
        const result = setTransitions(deps, def.id, cell.row.value, cell.value === null ? undefined : (cell.value as string[]));
        if (!result.ok) refusals.push({ rowId: cell.rowId, columnId: cell.columnId, reason: app.say(result.refusal) });
      }
    };
    inOneGesture(deps, ws.i18n.t('gesture.list.workflow', { label: def.label }), batch.edits.length, write);
    return { refusals };
  };
  const columns: GridColumn<ListValue>[] = [
    { id: 'value', title: t('config.value'), kind: 'text', width: 200, value: (row) => row.value },
    { id: 'next', title: t('config.workflow'), kind: 'text', width: 380, series: false, value: (row) => allowedAfter(transitions, row.value) ?? null, text, editable: () => locked ?? true, parse: read },
    { id: 'usage', title: t('config.inUse'), kind: 'integer', width: 100, value: (row) => usage.get(listKey(row.value)) ?? 0 },
  ];
  const picked = values.find((item) => item.value === open);
  const allowed = picked ? allowedAfter(transitions, picked.value) : undefined;
  const others = picked ? values.filter((item) => item.value !== picked.value) : [];
  const put = (next: readonly string[] | undefined): void => { if (picked) settled(app, setTransitions(deps, def.id, picked.value, next)); };
  return (
    <section class="config__stack" aria-label={t('config.workflow')} data-testid="list-workflow" data-list={def.id}>
      <h2 class="config__subtitle">{t('config.workflow')}</h2>
      <DataGrid<ListValue>
        key={def.id} testId="list-workflow-grid" label={t('config.workflow')} columns={columns} rows={[...values]} rowId={(row) => row.value} selectable={false}
        embedded={{ maxRows: 12 }} stateKey="config.listWorkflow" sortable={false} features={{ group: false }} onEdit={locked === undefined ? edit : undefined}
        rowAttributes={(row) => ({ 'data-testid': 'workflow-row', 'data-value': row.value, 'data-next': (allowedAfter(transitions, row.value) ?? ['*']).join('|') })}
        rowActionsShown="always" rowActionsWidth={44}
        rowActions={(row) => <IconButton size="sm" icon="edit" label={t('config.workflowOf', { value: row.value })} disabled={locked ?? false} onClick={() => setOpen(row.value)} data-testid="workflow-edit" />}
      />
      {picked ? (
        <Dialog title={t('config.workflowOf', { value: picked.value })} onClose={() => setOpen(null)} testId="workflow-dialog" footer={<Button onClick={() => setOpen(null)} data-autofocus>{t('kit.close')}</Button>}>
          <label class="config__role">
            <input type="checkbox" checked={allowed !== undefined} data-testid="workflow-restrict" onChange={(event) => put(event.currentTarget.checked ? others.map((item) => item.value) : undefined)} />
            {t('config.workflow.restrict')}
          </label>
          <div class="config__role-list">
            {others.map((item) => (
              <label key={item.value} class="config__role">
                <input
                  type="checkbox" disabled={allowed === undefined} checked={allowed === undefined || allowed.some((value) => listKey(value) === listKey(item.value))} data-testid="workflow-next" data-value={item.value}
                  onChange={(event) => put(event.currentTarget.checked ? [...(allowed ?? []), item.value] : (allowed ?? []).filter((value) => listKey(value) !== listKey(item.value)))}
                />
                {item.label ?? item.value}
              </label>
            ))}
          </div>
        </Dialog>
      ) : null}
    </section>
  );
}
