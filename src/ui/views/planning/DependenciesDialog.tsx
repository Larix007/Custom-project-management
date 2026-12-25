// F-SCH-34: the Dependencies window. Read only: "Choose a line" lists the
// lines of the living projects; a line lists its items with their float and
// whether they are critical; the item selected shows what it waits for and
// what waits for it (R-SCH-125). Go to linked item shows a link as the item,
// in its own line; the notes say what the calculation refuses of a line.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { dependencyLine, dependencyLines, lineKeyOfItem, type DependencyLineRow } from '../../../application/planning/dependency-lines';
import { dependencyView, type DependencyLink } from '../../../application/planning/dependency-view';
import { contextOf } from '../../../application/work/context';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';
import './dependencies.css';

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
    const chosen = rows.find((row) => `${row.projectId}|${row.key}` === picked) ?? rows[0];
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
          <table class="table" data-testid="deps-lines">
            <thead><tr><th>{t('planning.deps.col.project')}</th><th>{t('planning.deps.col.line')}</th><th>{t('planning.deps.col.count')}</th></tr></thead>
            <tbody>
              {rows.map((row) => {
                const id = `${row.projectId}|${row.key}`;
                return (
                  <tr key={id} aria-selected={chosen === row} class={chosen === row ? 'deps__row--on' : undefined} onClick={() => setPicked(id)} onDblClick={() => open(row)}>
                    <td>{row.project}</td>
                    <td><button type="button" class="deps__pick" onClick={() => setPicked(id)}>{nameOf(row)}</button></td>
                    <td>{row.count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
        <table class="table" data-testid="deps-items">
          <thead><tr>{['item', 'code', 'status', 'due', 'float', 'critical'].map((key) => <th key={key}>{t(`planning.deps.col.${key}`)}</th>)}</tr></thead>
          <tbody>
            {shown.activities.map((activity) => (
              <tr key={activity.id} data-id={activity.id} aria-selected={activity === current} class={activity === current ? 'deps__row--on' : undefined} onClick={() => { setItem(activity.id); setLink(undefined); }}>
                <td><button type="button" class="deps__pick" onClick={() => { setItem(activity.id); setLink(undefined); }}>{activity.label}</button></td>
                <td>{activity.code}</td><td>{activity.status}</td><td>{date(activity.due)}</td><td>{activity.float}</td><td>{activity.critical ? t('planning.deps.yes') : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p class="deps__buttons">
        <Button disabled={!current} onClick={show} data-testid="deps-show">{t('planning.deps.show')}</Button>
        <Button onClick={() => refresh((n) => n + 1)} data-testid="deps-refresh">{t('planning.deps.refresh')}</Button>
      </p>
      {notes.map((note) => <p key={note} class="dialog__text" data-testid="deps-note">{note}</p>)}
      {!view ? <p class="dialog__text" data-testid="deps-none">{t('planning.deps.selectItem')}</p> : links.length === 0 ? <p class="dialog__text" data-testid="deps-none">{t('planning.deps.noLink')}</p> : (
        <table class="table" data-testid="deps-links">
          <thead><tr>{['link', 'item', 'code', 'source', 'due', 'float', 'note'].map((key) => <th key={key}>{t(`planning.deps.col.${key}`)}</th>)}</tr></thead>
          <tbody>
            {links.map((row, index) => (
              <tr key={`${row.side}-${index}`} data-side={row.side} aria-selected={row === selected} class={row === selected ? 'deps__row--on' : undefined} onClick={() => setLink(index)} onDblClick={() => go(row)}>
                <td>{t(`planning.deps.${row.side}`)}</td>
                <td><button type="button" class="deps__pick" onClick={() => setLink(index)}>{row.label}</button></td>
                <td>{row.code}</td><td>{t(row.sourceKey)}</td><td>{date(row.due)}</td><td>{row.float}</td>
                <td>{[...row.notes.map((note) => t(note)), row.critical ? t('planning.deps.critical') : ''].filter((note) => note !== '').join('; ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p class="deps__buttons">
        <Button disabled={links.length === 0} title={t('planning.deps.go.tip')} onClick={() => go(selected)} data-testid="deps-go">{t('planning.deps.go')}</Button>
      </p>
      <p class="dialog__text deps__help" data-testid="deps-help">{t('planning.deps.help')}</p>
    </Dialog>
  );
}
