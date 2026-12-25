// What the versions of the baseline do of a demonstration (Tracker Set_Demo,
// F-APP-04, V-223): once its records are loaded, the baseline of each project
// that carries a forecast is taken from that forecast as a draft, left to
// approve. The baseline is never typed by the demonstration.
import type { BudgetServices } from '../budget/context';
import { sayer, versionContext } from './context';
import { snapshotOf, startRevision } from './revisions';

/** The name the step is plugged under: a pack asks for it in the `steps` of its demonstration. */
export const DEMO_DRAFT_STEP = 'budget.versions.draft';
/** Set_Demo: the refusals named in the report. */
const REFUSALS_SHOWN = 2;

/** F-APP-04: the drafts taken for the projects the load created; returns the lines of the report (none when the pack keeps no version). */
export function demoDrafts(services: BudgetServices, records: readonly { entity: string; id: string }[]): string[] {
  const v = versionContext(services);
  if (!v) return [];
  const f = v.revisions.fields;
  const projectEntity = services.store.entityDef(v.revisions.entity)?.fields.find((field) => field.key === f.project)?.ref;
  let drafts = 0;
  const refusals: string[] = [];
  for (const record of records) {
    if (record.entity !== projectEntity) continue;
    const live = versionContext(services) ?? v;
    // Only a project whose items carry a cost has a forecast to copy.
    if (snapshotOf(services, live, record.id).targets.length === 0) continue;
    const done = startRevision(services, record.id, 'forecast');
    if (done.ok) drafts += 1;
    else refusals.push(done.message.replace(/\s+/g, ' '));
  }
  const say = sayer(services, v);
  const lines = [say('VER_DEMO_DRAFTS', { count: drafts })];
  // Set_Rules.JoinLimited: the first refusals, then how many more.
  const shown = refusals.slice(0, REFUSALS_SHOWN);
  if (refusals.length > shown.length) shown.push(`... and ${refusals.length - shown.length} more`);
  if (refusals.length > 0) lines.push(say('VER_DEMO_REFUSED', { reasons: shown.join(' / ') }));
  return lines;
}
