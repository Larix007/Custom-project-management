// What every grid of the application gets from the shell without its screen asking (architecture
// § 8 bis B and D): the export of what it displays, saved as a file, and a place where a grid that keeps
// its own arrangement remembers it for the user in use - on this device, beside the workspace, like
// the view each screen was left on. An arrangement kept there is a gesture Ctrl+Z undoes
// (view-history.ts), like the arrangement of a list that has saved views.
import { csvOptionsFor } from '../../application/tables/csv';
import { exportTable } from '../../application/tables/export';
import type { GridStateMemory, KitEnv } from '../kit/context';
import { EMPTY_VIEW, type GridViewState } from '../kit/grid';
import type { App } from './app-model';
import { viewHistoryOf } from './view-history';

/** The screen an arrangement kept by a grid belongs to, among those the history of the arrangements knows. */
const targetOf = (key: string): string => `kept:${key}`;
const KEPT_VIEW = '';

export function gridStateMemory(app: App): GridStateMemory {
  const memoryKey = (key: string): string => `jalons.grid.${app.personal.profiles.current().id}.${key}`;
  const history = viewHistoryOf(app);
  const asState = (raw: unknown): GridViewState => (typeof raw === 'object' && raw !== null ? raw as GridViewState : EMPTY_VIEW);
  const keep = (key: string, state: unknown): void => app.env.memory.set(memoryKey(key), JSON.stringify(state));
  return {
    read(key) {
      const text = app.env.memory.get(memoryKey(key));
      if (text === null) return undefined;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        return undefined;
      }
    },
    write(key, next, previous, spelled) {
      keep(key, next);
      history.record(targetOf(key), { viewId: KEPT_VIEW, state: asState(previous) }, { viewId: KEPT_VIEW, state: asState(next) }, asState(spelled ?? previous));
    },
    attach: (key, show) => history.attach(targetOf(key), (shown) => {
      keep(key, shown.state);
      show(shown.state);
    }),
  };
}

/** The file of a table a grid displays, told to the user once saved. */
export function gridExport(app: App): NonNullable<KitEnv['exportTable']> {
  return (table, format) => {
    const file = exportTable(app.env, table, format, { csv: csvOptionsFor(app.ws.config.pack().locale) });
    app.notifier.note(app.t('records.exported', { file }));
  };
}
