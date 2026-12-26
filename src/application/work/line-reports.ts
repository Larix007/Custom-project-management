// What a new line received from the template of its project (R-SCH-135), kept
// from the rule that creates the items - it has no interface - until the
// gesture is written: the interface then says it once, whatever screen, paste
// or import wrote the line (Sch_PhaseApply.StageNewTransition).
import { TEMPLATE_APPLY_TEXTS } from '../../domain/work/template-texts';
import type { ChangeSet } from '../../domain/model/records';
import type { WorkServices } from './context';
import { sayOf, type SpokenServices } from './say';

/** What one new line received; `waiting`: the elements reserved to values it has not (its field named). */
export interface LineReport { line: string; template: string; items: number; subItems: number; waiting: number; field: string; problems: string[] }

/** What is said of the gesture (the `SavedReport` of the interface): `brief`, in passing. */
export interface LineNote { text: string; level?: 'warning'; brief?: true }

const REPORTS = new WeakMap<object, Map<string, LineReport>>();

const reportsOf = (services: Pick<WorkServices, 'store'>): Map<string, LineReport> => {
  let reports = REPORTS.get(services.store);
  if (!reports) REPORTS.set(services.store, reports = new Map());
  return reports;
};

export const noteLineReport = (services: Pick<WorkServices, 'store'>, lineId: string, report: LineReport): void => { reportsOf(services).set(lineId, report); };

/** The reports of the lines a gesture created, each said once; those of a write that was refused or only tried are dropped. */
export function takeLineReports(services: SpokenServices & Pick<WorkServices, 'store'>, change: Pick<ChangeSet, 'changes'>): LineNote[] {
  const kept = reportsOf(services);
  if (kept.size === 0) return [];
  const found = change.changes.flatMap((one) => (one.before === undefined && kept.has(one.id) ? [kept.get(one.id)!] : []));
  kept.clear();
  if (found.length === 0) return [];
  const say = sayOf(services, TEMPLATE_APPLY_TEXTS);
  const out: LineNote[] = [];
  const served = found.filter((report) => report.items > 0);
  const untyped = found.filter((report) => report.waiting > 0);
  if (found.length === 1) {
    const only = found[0]!;
    const texts = [
      ...(only.items > 0 ? [say('work.template.lineDone', { line: only.line, items: only.items, subItems: only.subItems, template: only.template })] : []),
      ...(only.waiting > 0 ? [say('work.template.lineWaits', { count: only.waiting, template: only.template, field: only.field })] : []),
    ];
    if (texts.length > 0) out.push({ text: texts.join(' '), brief: true });
  } else if (served.length > 0) {
    out.push({ text: untyped.length > 0 ? say('work.template.linesUntyped', { count: untyped.length, field: untyped[0]!.field }) : say('work.template.linesDone', { count: served.length }), brief: true });
  }
  const problems = found.flatMap((report) => report.problems.map((problem) => `${report.line}: ${problem}`));
  if (problems.length > 0) out.push({ text: `${say('work.template.lineProblems')}\n\n${problems.join('\n')}`, level: 'warning' });
  return out;
}
