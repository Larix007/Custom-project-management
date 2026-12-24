// "Load the demonstration": a set of records the composition root supplies
// (the shell knows no pack), written in one gesture, undone in one step.
import type { Command } from '../../application/commands';
import { createRecords } from '../../application/records/actions';
import type { App } from './app-model';

export interface DemoRecord {
  entity: string;
  values: Record<string, unknown>;
}

/** Builds the records for today; `suffix` sets a second load apart from the first (other ids, other names). */
export type DemoBuilder = (today: string, suffix: string) => DemoRecord[];

const MAX_LOADS = 50;

export function demoCommand(app: App, build: DemoBuilder): Command {
  const { t, ws, notifier } = app;
  const taken = (records: DemoRecord[]): boolean =>
    records.some((record) => typeof record.values.id === 'string' && ws.store.table(record.entity).get(record.values.id) !== undefined);
  return {
    id: 'workspace.demo', label: () => t('shell.loadDemo'), writes: true, group: 'workspace',
    run() {
      const today = ws.clock().slice(0, 10);
      // Loaded again, the demonstration takes other ids and names: nothing is overwritten, even what was deleted.
      let load = 1;
      let records = build(today, '');
      while (taken(records) && load < MAX_LOADS) {
        load += 1;
        records = build(today, ` ${load}`);
      }
      const loaded = createRecords(ws.store, records, { label: t('gesture.demo') });
      if (!loaded.ok) {
        void notifier.inform(app.say(loaded.refusal), { level: 'warning' });
        return;
      }
      notifier.note(t('shell.demoLoaded', { count: loaded.value }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    },
  };
}
