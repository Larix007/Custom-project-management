// The agenda on a dashboard: the same query as the view (readAgenda), as
// counters and as the first lines to start with; a click opens the item.
import type { JSX } from 'preact';
import { readAgenda } from '../../../application/agenda/agenda';
import { displayLabel } from '../../../domain/agenda/wording';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { WidgetProps } from '../../shell/plugins';
import { servicesOf } from './state';
import { firstWeekday } from '../../../domain/personal/formats';

const SHOWN = 6;

function useAgenda(projectId: string | undefined) {
  const app = useApp();
  useDataVersion();
  return { app, agenda: readAgenda(servicesOf(app), { projectId, firstWeekday: firstWeekday(app.personal.prefs.weekStart()) }) };
}

export function AgendaWidget({ projectId }: WidgetProps): JSX.Element {
  const { app, agenda } = useAgenda(projectId);
  const { t } = app;
  const groups = (agenda?.lines ?? []).filter((line) => line.indent === 0);
  if (!agenda || groups.length === 0) return <p class="widget__empty" data-testid="agenda-widget">{t(agenda ? 'agenda.empty' : 'agenda.none')}</p>;
  return (
    <ul class="agenda-widget" data-testid="agenda-widget">
      {groups.slice(0, SHOWN).map((line) => (
        <li key={line.id}>
          <button type="button" class={`agenda-widget__line${line.band === 'overdue' ? ' agenda-widget__line--late' : ''}`} onClick={() => app.openRecord(line.entity, line.id)}>
            <span class="agenda-widget__date">{line.next ? app.formats().date(line.next) : ''}</span>
            <span class="agenda-widget__label">{displayLabel({ ...line, indent: 0 }, t as never)}</span>
          </button>
        </li>
      ))}
      {groups.length > SHOWN ? <li class="agenda-widget__more">{t('agenda.widget.more', { count: groups.length - SHOWN })}</li> : null}
    </ul>
  );
}

export function AgendaCountsWidget({ projectId }: WidgetProps): JSX.Element {
  const { app, agenda } = useAgenda(projectId);
  const { t } = app;
  if (!agenda) return <p class="widget__empty">{t('agenda.none')}</p>;
  const { result } = agenda;
  const tiles: [string, number, string][] = [
    ['agenda.widget.late', result.overdue, result.overdue > 0 ? 'bad' : ''], ['agenda.widget.blocked', result.blocked, result.blocked > 0 ? 'warn' : ''],
    ['agenda.widget.shown', result.groups, ''], ['agenda.widget.undated', result.undated, ''],
  ];
  return (
    <div class="agenda-counts" data-testid="agenda-counts">
      {tiles.map(([key, count, tone]) => (
        <div key={key} class={`agenda-counts__tile${tone ? ` agenda-counts__tile--${tone}` : ''}`}>
          <span class="agenda-counts__number">{count}</span>
          <span class="agenda-counts__label">{t(key)}</span>
        </div>
      ))}
    </div>
  );
}
