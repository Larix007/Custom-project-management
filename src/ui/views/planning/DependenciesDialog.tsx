// F-SCH-34: the Dependencies window. Read only: "Choose a line" lists the
// lines of the living projects; a line lists its items with their float and
// whether they are critical; the item selected shows what it waits for and
// what waits for it (R-SCH-125). Go to linked item shows a link as the item,
// in its own line; the notes say what the calculation refuses of a line.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { dependencyLine, dependencyLines, lineKeyOfItem, type DependencyActivity, type DependencyLineRow } from '../../../application/planning/dependency-lines';
import { dependencyView, type DependencyLink } from '../../../application/planning/dependency-view';
import { contextOf } from '../../../application/work/context';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';
import './dependencies.css';

type LinkRow = DependencyLink & { index: number };
const lineId = (row: DependencyLineRow): string => `${row.projectId}|${row.key}`;

export interface DependenciesProps { itemId?: string; line?: { projectId: string; key: string }; onClose(): void }

export function DependenciesDialog({ itemId, line, onClose }: DependenciesProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const services = servicesOf(app);
  const date = (iso: string): string => (iso === '' ? '' : app.formats().date(iso));
  const opened = itemId ? lineKeyOfItem(services, itemId) : line;
  const [at, setAt] = useState<{ projectId: string; key: string } | undefined>(opened);
  const [picked, setPicked] = useState<string | undefined>(opened ? undefined : dependencyLines(services)[0]?.key);
  const [item, setItem] = useState<string | undefined>(itemId);
  const [link, setLink] = useState<number | undefined>(undefined);
  const [, refresh] = useState(0);
  const nameOf = (row: DependencyLineRow): string => (row.root ? t('planning.deps.rootLine') : t('planning.deps.lowerLine', { level: row.level, label: row.own }));
  const footerClose = <Button onClick={onClose} data-testid="deps-close">{t('kit.close')}</Button>;

  const shown = at ? dependencyLine(services, at.projectId, at.key) : undefined;
  if (!at || !shown) {
    const rows = dependencyLines(services);
    const chosen = rows.find((row) => lineId(row) === picked) ?? rows[0];
    const lineColumns: GridColumn<DependencyLineRow>[] = [
      { id: 'project', title: t('planning.deps.col.project'), kind: 'text', width: 240, value: (row) => row.project },
      { id: 'line', title: t('planning.deps.col.line'), kind: 'text', width: 320, value: nameOf },
      { id: 'count', title: t('planning.deps.col.count'), kind: 'integer', width: 110, value: (row) => row.count },
    ];
    const open = (row: DependencyLineRow | undefined): void => { if (row) { setAt({ projectId: row.projectId, key: row.key }); setItem(undefined); setLink(undefined); } };
    return (
      <Dialog
        title={t('planning.deps.window')} onClose={onClose} wide testId="deps"
        footer={<>{footerClose}<Button variant="primary" disabled={!chosen} onClick={() => open(chosen)} data-autofocus data-testid="deps-open">{t('planning.deps.openLine')}</Button></>}
      >
        <h3 class="deps__heading" data-testid="deps-title">{t('planning.deps.chooseLine')}</h3>
        {at && !shown ? <p class="dialog__text" data-testid="deps-line-gone">{t('planning.deps.lineGone')}</p> : null}
        <p class="dialog__text" style="white-space: pre-line">{t('planning.deps.chooseLine.text')}</p>
        {rows.length === 0 ? <p class="dialog__text" data-testid="deps-empty">{t('planning.deps.noProject')}</p> : (
          // The lines are a table like another (principle B): the active row is the line chosen, a double click opens it.
          <DataGrid<DependencyLineRow>
            testId="deps-lines" label={t('planning.deps.chooseLine')} columns={lineColumns} rows={rows} rowId={lineId} selectable={false}
            embedded stateKey="planning.deps.lines" features={{ fill: false }} activeRowId={chosen ? lineId(chosen) : undefined}
            onActiveCellChange={(rowId) => { if (rowId) setPicked(rowId); }} onOpenRow={open}
          />
        )}
      </Dialog>
    );
  }

  const current = shown.activities.find((activity) => activity.id === item) ?? shown.activities[0];
  const view = current ? dependencyView(services, current.id) : undefined;
  const links = view?.links ?? [];
  const selected = link !== undefined ? links[link] : undefined;
  const go = (target: DependencyLink | undefined): void => {
    if (!target) { void app.notifier.inform(t('planning.deps.selectLink'), { title: t('planning.deps.window') }); return; }
    if (!target.id) { void app.notifier.inform(t('planning.deps.passThrough', { type: target.label }), { title: t('planning.deps.window') }); return; }
    const next = lineKeyOfItem(services, target.id);
    if (!next) { void app.notifier.inform(t('planning.deps.gone'), { title: t('planning.deps.window'), level: 'warning' }); return; }
    setAt(next); setItem(target.id); setLink(undefined);
  };
  // "Show in Schedule": the project of the item is shown, with the item opened beside it.
  const show = (): void => {
    const entity = contextOf(app.ws)?.options.item.entity;
    if (!current || !entity) return;
    onClose();
    // F-SCH-34 "Show in Schedule": the schedule of the item with its cell selected, when a view shows schedules; else its project and its record.
    const inSchedule = { args: { item: current.id } };
    if (app.registry.get('matrix.show') && app.state('matrix.show', inSchedule).enabled) { void app.run('matrix.show', inSchedule); return; }
    app.navigate({ page: 'project', projectId: shown.projectId });
    app.openRecord(entity, current.id);
  };
  const title = shown.root ? t('planning.deps.title.root', { project: shown.project }) : t('planning.deps.title.lower', { level: shown.level, label: shown.label });
  const itemColumns: GridColumn<DependencyActivity>[] = [
    { id: 'item', title: t('planning.deps.col.item'), kind: 'text', width: 240, value: (activity) => activity.label },
    { id: 'code', title: t('planning.deps.col.code'), kind: 'text', width: 110, value: (activity) => activity.code },
    { id: 'status', title: t('planning.deps.col.status'), kind: 'text', width: 130, value: (activity) => activity.status },
    { id: 'due', title: t('planning.deps.col.due'), kind: 'date', width: 120, value: (activity) => activity.due, text: (activity) => date(activity.due) },
    { id: 'float', title: t('planning.deps.col.float'), kind: 'text', width: 90, align: 'right', value: (activity) => activity.float },
    { id: 'critical', title: t('planning.deps.col.critical'), kind: 'text', width: 90, value: (activity) => (activity.critical ? t('planning.deps.yes') : '') },
  ];
  const linkRows: LinkRow[] = links.map((row, index) => ({ ...row, index }));
  const linkColumns: GridColumn<LinkRow>[] = [
    { id: 'link', title: t('planning.deps.col.link'), kind: 'text', width: 110, value: (row) => t(`planning.deps.${row.side}`) },
    { id: 'item', title: t('planning.deps.col.item'), kind: 'text', width: 220, value: (row) => row.label },
    { id: 'code', title: t('planning.deps.col.code'), kind: 'text', width: 100, value: (row) => row.code },
    { id: 'source', title: t('planning.deps.col.source'), kind: 'text', width: 150, value: (row) => t(row.sourceKey) },
    { id: 'due', title: t('planning.deps.col.due'), kind: 'date', width: 120, value: (row) => row.due, text: (row) => date(row.due) },
    { id: 'float', title: t('planning.deps.col.float'), kind: 'text', width: 90, align: 'right', value: (row) => row.float },
    { id: 'note', title: t('planning.deps.col.note'), kind: 'text', width: 220, value: (row) => [...row.notes.map((note) => t(note)), row.critical ? t('planning.deps.critical') : ''].filter((note) => note !== '').join('; ') },
  ];
  const notes = [
    shown.problem !== '' ? t('planning.deps.notCalculated', { reason: shown.problem }) : '',
    shown.projectProblem !== '' ? t('planning.deps.projectNotCalculated', { reason: shown.projectProblem }) : '',
  ].filter((note) => note !== '');
  return (
    <Dialog
      title={t('planning.deps.window')} onClose={onClose} wide testId="deps"
      footer={<><Button onClick={() => { setAt(undefined); setPicked(`${shown.projectId}|${shown.key}`); }} data-testid="deps-lines-back">{t('planning.deps.lines')}</Button>{footerClose}</>}
    >
      <h3 class="deps__heading" data-testid="deps-title">{title}</h3>
      <p class="dialog__text">{t('planning.deps.lineText')}</p>
      {shown.activities.length === 0 ? <p class="dialog__text" data-testid="deps-empty">{t('planning.deps.noItem')}</p> : (
        <DataGrid<DependencyActivity>
          key={`${shown.projectId}|${shown.key}`} testId="deps-items" label={title} columns={itemColumns} rows={shown.activities} rowId={(activity) => activity.id} selectable={false}
          embedded={{ maxRows: 8 }} stateKey="planning.deps.items" features={{ fill: false }} activeRowId={current?.id} rowAttributes={(activity) => ({ 'data-id': activity.id })}
          onActiveCellChange={(rowId) => { if (rowId && rowId !== current?.id) { setItem(rowId); setLink(undefined); } }}
        />
      )}
      <p class="deps__buttons">
        <Button disabled={!current} onClick={show} data-testid="deps-show">{t('planning.deps.show')}</Button>
        <Button onClick={() => refresh((n) => n + 1)} data-testid="deps-refresh">{t('planning.deps.refresh')}</Button>
      </p>
      {notes.map((note) => <p key={note} class="dialog__text" data-testid="deps-note">{note}</p>)}
      {!view ? <p class="dialog__text" data-testid="deps-none">{t('planning.deps.selectItem')}</p> : links.length === 0 ? <p class="dialog__text" data-testid="deps-none">{t('planning.deps.noLink')}</p> : (
        <DataGrid<LinkRow>
          key={current?.id} testId="deps-links" label={t('planning.deps.window')} columns={linkColumns} rows={linkRows} rowId={(row) => `${row.side}-${row.index}`} selectable={false}
          embedded={{ maxRows: 8 }} stateKey="planning.deps.links" features={{ fill: false }} rowAttributes={(row) => ({ 'data-side': row.side })}
          onActiveCellChange={(rowId) => setLink(rowId ? linkRows.find((row) => `${row.side}-${row.index}` === rowId)?.index : undefined)} onOpenRow={go}
        />
      )}
      <p class="deps__buttons">
        <Button disabled={links.length === 0} title={t('planning.deps.go.tip')} onClick={() => go(selected)} data-testid="deps-go">{t('planning.deps.go')}</Button>
      </p>
      <p class="dialog__text deps__help" data-testid="deps-help">{t('planning.deps.help')}</p>
    </Dialog>
  );
}
