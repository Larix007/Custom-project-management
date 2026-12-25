// What the window of a record shows between the groups of its form, as the
// pack describes it: lines a feature computes from what is typed, a list of
// what the record contains, buttons that run commands. And the list windows
// themselves: ONE list of records (the shared grid), with the title, the
// subtitle and the columns of the pack.
import type { JSX } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';
import type { FormExtraSpec, ListWindowSpec, WindowMode } from '../../../domain/config/form-windows';
import type { Rec } from '../../../domain/model/records';
import type { EntityDef } from '../../../domain/model/schema';
import { childPreset, recordTitle } from '../../../domain/records';
import { fillTemplate } from '../../../domain/util/text';
import { Button } from '../../kit/Button';
import type { FormState } from '../../kit/form';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { RecordList } from './RecordList';
import { infoLines, listWindow, partInput } from './window';
import { computedColumns, fieldColumns } from './window-columns';
import { drawerTabs, windowTab } from './window-state';

export function windowTitleOf(app: App, spec: ListWindowSpec, parentDef: EntityDef, parent: Rec): string {
  const worded = spec.parentText ? app.plugins.listParts.get(spec.parentText.part)?.text(app, parentDef.key, parent, spec.parentText.key) : undefined;
  if (worded) return fillTemplate(spec.title, { parent: worded });
  return fillTemplate(spec.title, { parent: app.refLabel({ key: spec.parentField, label: '', kind: 'ref', ref: parentDef.key }, parent.id) || recordTitle(parentDef, parent, app.ws.store) });
}

/** A list window under the record it is opened on. */
export function WindowList({ spec, parentDef, parent, heading }: { spec: ListWindowSpec; parentDef: EntityDef; parent: Rec; heading?: boolean }): JSX.Element | null {
  const app = useApp();
  const def = app.ws.store.entityDef(spec.entity);
  const extra = useMemo(() => computedColumns(app, spec), [spec]);
  const columns = useMemo(() => fieldColumns(spec), [spec]);
  // When the window leaves the screen for the form of one of its rows (its Add, its Edit), that form knows where it was
  // asked from; a window that is simply closed, or left for another record, is no one's origin.
  useEffect(() => () => {
    const next = app.ui.get().drawer;
    if (next && next.entity === spec.entity) drawerTabs.leave({ entity: parentDef.key, id: parent.id, tab: windowTab(spec.id) });
  }, [spec.id, parentDef.key, parent.id]);
  if (!def) return null;
  return (
    <section class="record-window" data-testid={`window-${spec.id}`} aria-label={spec.label ?? def.labelPlural}>
      {heading ? <h3 class="record-window__title" data-testid="window-title">{windowTitleOf(app, spec, parentDef, parent)}</h3> : null}
      {spec.subtitle ? <p class="record-window__subtitle">{spec.subtitle}</p> : null}
      <RecordList
        entity={spec.entity} embedded testId={`children-${spec.entity}`} viewColumns={columns} extraColumns={extra.length > 0 ? extra : undefined}
        scope={{ field: spec.parentField, id: parent.id, preset: childPreset(def, spec.parentField, parentDef, parent) }}
      />
    </section>
  );
}

export interface ExtraSectionProps {
  def: EntityDef;
  mode: WindowMode;
  record?: Rec;
  extra: FormExtraSpec;
  state: FormState;
}

/** One section of a window that is not made of fields. */
export function ExtraSection({ def, mode, record, extra, state }: ExtraSectionProps): JSX.Element | null {
  const app = useApp();
  if (extra.kind === 'info') {
    const lines = infoLines(app, extra.part, partInput(def, mode, record, state), extra.keys);
    if (lines.length === 0) return null;
    return (
      <dl class="form__info" data-testid={`form-info-${extra.id}`}>
        {lines.map((line) => (line.note
          ? <div key={line.key} class="form__info-note" data-info={line.key}>{line.value}</div>
          : <div key={line.key} data-info={line.key} title={line.tip}><dt>{line.label}</dt><dd>{line.value}</dd></div>))}
      </dl>
    );
  }
  if (extra.kind === 'list') {
    const spec = extra.window ? listWindow(app, extra.window) : undefined;
    if (!spec) return null;
    if (!record) return <p class="form__note" data-testid={`form-pending-${extra.id}`}>{extra.pending ?? app.t('records.window.pending')}</p>;
    return <WindowList spec={spec} parentDef={def} parent={record} />;
  }
  const args = { entity: def.key, ids: record ? [record.id] : [], draft: state.draft };
  const selection = record ? { entity: def.key, ids: [record.id] } : undefined;
  const items = app.menu(extra.commands ?? [], { args, selection });
  return (
    <div class="form__buttons">
      {items.map((item) => (item.kind === 'separator' ? null : (
        <Button key={item.id} size="sm" disabled={item.enabled ? false : item.reason ?? true} onClick={() => void app.run(item.id, { args, selection: record ? { entity: def.key, ids: [record.id] } : undefined })} data-testid={`form-action-${item.id}`}>{item.label}</Button>
      )))}
    </div>
  );
}
