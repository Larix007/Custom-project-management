// What a change of level says, sentence by sentence (R-SCH-53..56; port of the
// texts of Dom_LevelConvert and Dom_LevelChange): the question project by
// project, what else it entails, the report, the lines of the log. The words
// are templates (`domain/work/level-texts`); nothing here is written in the data.
import type { Rec } from '../../domain/model/records';
import type { EntityDef, LevelDef } from '../../domain/model/schema';
import { isDeleted } from '../../domain/data/deleted';
import { matches } from '../../domain/util/conditions';
import { formatCents } from '../../domain/util/money';
import type { LevelSay } from '../../domain/work/level-texts';
import type { LineRef, WorkContext } from '../../domain/work/model';
import { namedLines } from '../../domain/work/off-level';
import type { LevelPlaces } from './level-say';
import type { LevelPastHook, LevelTotals, PastSums } from './level-past';

/** An amount as "1,234.50". */
export const amountText = (amount: number): string => formatCents(Math.round(amount), { group: ',', decimal: '.' });

export interface Speaker { say: LevelSay; places: LevelPlaces; past?: LevelPastHook; /** The items carry amounts (option `levelChange.amounts`). */ amounts: boolean }

const partsText = (lines: readonly string[]): string => (lines.length > 0 ? ` (${namedLines(lines)})` : '');
const costText = (speaker: Speaker, cost: number): string => (speaker.amounts ? speaker.say('work.level.cost', { amount: amountText(cost) }) : '');
const takenText = (speaker: Speaker, sums?: PastSums): string => (!speaker.amounts ? '' : speaker.past && sums ? speaker.past.taken(sums.converted) : speaker.say('work.level.taken'));
const after = (text: string): string => (text === '' ? '' : `; ${text}`);
/** Where the old items stay, as the sentence of the past names it: "the PN Level", "the project row". */
const staysAt = (speaker: Speaker, from: LevelDef): { lower: string; upper: string } => ({ lower: speaker.say('work.level.on', { level: from.label }), upper: speaker.places.where(from) });

export interface MergePlan { project: string; from: LevelDef; to: LevelDef; count: number; lines: string[]; cost: number; targetExists: boolean; refusal: string; sums?: PastSums }

/** "P-100: 3 activity(ies) (P1, P2, P3), forecast cost 1,200.00 -> one project activity." (MergeLine) */
export function mergePlan(speaker: Speaker, plan: MergePlan): string {
  const { say, places, past } = speaker;
  const base = { project: plan.project, count: plan.count, from: plan.from.label, to: plan.to.label, parts: partsText(plan.lines), cost: costText(speaker, plan.cost) };
  if (plan.refusal !== '') return say('work.level.plan.mergeRefused', { ...base, refusal: plan.refusal });
  const taken = takenText(speaker, plan.sums);
  return say('work.level.plan.merge', {
    ...base, outcome: say(plan.targetExists ? 'work.level.plan.existing' : 'work.level.plan.new', { at: places.where(plan.to) }),
    taking: taken === '' ? '' : say('work.level.plan.taking', { taken }), past: past && plan.sums ? after(past.stays(plan.sums, true, staysAt(speaker, plan.from))) : '',
  });
}

export interface SplitPlan { project: string; from: LevelDef; to: LevelDef; count: number; cost: number; subItems: number; first?: LineRef; refusal: string; sums?: PastSums }

/** "P-100: the project activity, forecast cost 300.00 -> one activity on each of its 3 open PN Level(s), ..." (SplitLine) */
export function splitPlan(speaker: Speaker, plan: SplitPlan): string {
  const { say, places, past } = speaker;
  const base = { project: plan.project, one: places.one(plan.from), count: plan.count, from: plan.from.label, to: plan.to.label, cost: costText(speaker, plan.cost) };
  if (plan.refusal !== '') return say('work.level.plan.splitRefused', { ...base, refusal: plan.refusal });
  const taken = takenText(speaker, plan.sums);
  return say('work.level.plan.split', {
    ...base, share: taken === '' ? '' : say('work.level.plan.share', { taken, count: plan.count }),
    past: past && plan.sums ? after(past.stays(plan.sums, false, staysAt(speaker, plan.from))) : '',
    tasks: plan.subItems > 0 && plan.first ? say('work.level.plan.tasks', { count: plan.subItems, line: places.line(plan.first) }) : '',
  });
}

export interface Facts {
  items: readonly Rec[]; subItems: number; milestones: readonly string[]; reserved: number; links: number;
  /** An item carries amounts a deletion takes out of the totals. */
  counted: boolean;
  /** The level the type leaves, as its lines are called. */
  where: string;
}

/** What else the question tells (OtherFacts): what Delete takes along or leaves, who cites the type. */
export function otherFacts(speaker: Speaker, ctx: WorkContext, schema: readonly EntityDef[], facts: Facts): string[] {
  const { say } = speaker;
  const out: string[] = [];
  if (facts.subItems > 0) out.push(say('work.level.fact.tasks', { count: facts.subItems }));
  const attached = attachedRows(ctx, schema, facts.items).map(({ entity, label, count }) => {
    const own = say(`work.level.fact.attached.${entity}`, { count });
    return own.startsWith('work.level.') ? say('work.level.fact.attachedOne', { count, label }) : own;
  });
  if (attached.length > 0) {
    const last = attached[attached.length - 1]!;
    out.push(say('work.level.fact.attached', { attached: attached.length === 1 ? last : say('work.level.fact.and', { first: attached.slice(0, -1).join(', '), last }) }));
  }
  if (facts.counted) out.push(say(facts.items.length > 1 ? 'work.level.fact.budget' : 'work.level.fact.budgetOne'));
  if (facts.milestones.length > 0) out.push(say(facts.items.length > 0 ? 'work.level.fact.milestones' : 'work.level.fact.milestonesNone', { names: facts.milestones.join(', '), where: facts.where }));
  if (facts.reserved > 0) out.push(say('work.level.fact.reserved', { count: facts.reserved }));
  if (facts.links > 0) out.push(say('work.level.fact.links', { count: facts.links }));
  return out;
}

/** The living rows of other tables that name the items (budget lines, estimates): Delete leaves them, hidden. */
function attachedRows(ctx: WorkContext, schema: readonly EntityDef[], items: readonly Rec[]): { entity: string; label: string; count: number }[] {
  const own = ctx.options.item.entity;
  const named = ctx.options.levelChange?.attached;
  const out: { entity: string; label: string; count: number }[] = [];
  for (const def of schema) {
    if (def.key === own || def.key === ctx.options.subItems?.entity || (named && !named.includes(def.key))) continue;
    const seen = new Set<string>();
    for (const field of def.fields) {
      if (field.ref !== own) continue;
      for (const item of items) for (const rec of ctx.reader.table(def.key).find(field.key, item.id)) if (!isDeleted(rec) && !(def.derivedRows && matches(rec, def.derivedRows))) seen.add(rec.id);
    }
    if (seen.size > 0) out.push({ entity: def.key, label: def.labelPlural.toLowerCase(), count: seen.size });
  }
  return out;
}

/**
 * MergeReport, SplitReport ("N ECE row(s) stay on..."): the rows of other tables a conversion leaves on the items it converts,
 * for the tables the pack words (`work.level.done.stay.<entity>.merge` or `.split`); the others are told by the totals.
 */
export function stayingText(speaker: Speaker, ctx: WorkContext, schema: readonly EntityDef[], items: readonly Rec[], merge: boolean): string {
  return attachedRows(ctx, schema, items).map(({ entity, count }) => {
    const own = speaker.say(`work.level.done.stay.${entity}.${merge ? 'merge' : 'split'}`, { count });
    return own.startsWith('work.level.') ? '' : own;
  }).join('');
}

/** What the answers do (QuestionFoot), a sentence each. */
export function questionFoot(speaker: Speaker, from: LevelDef, to: LevelDef, root: LevelDef, merge: boolean, levelChanges: boolean): string[] {
  const { say, places, past } = speaker;
  const params = { root: root.label, from: from.label, to: to.label, at: places.where(to) };
  return [
    say(merge ? 'work.level.foot.merge' : 'work.level.foot.split', params),
    ...(past ? [say('work.level.foot.past', { ...params, baseline: past.untouched() })] : []),
    say('work.level.foot.delete', params), ...(levelChanges ? [] : [say('work.level.foot.leave', params)]), say('work.level.foot.undo', params),
  ];
}

export interface MergeDone {
  project: string; from: LevelDef; count: number; lines: string[]; made: 'created' | 'restored' | 'existing'; status: string; start: string | null; end: string | null;
  sums?: PastSums; kept: number; subItems: number; staying: string; totals?: LevelTotals;
}

const checkedText = (speaker: Speaker, totals?: LevelTotals): string => (speaker.past && totals ? speaker.say('work.level.done.checked', { totals: speaker.past.totalsText(totals) }) : '');
const fateText = (say: LevelSay, deleted: number, kept: number): string =>
  [deleted > 0 ? say('work.level.past.deleted', { count: deleted }) : '', kept > 0 ? say('work.level.past.closed', { count: kept }) : ''].filter((part) => part !== '').join(', ');

/** "P-100: one project activity created from 3 PN Level activity(ies) (P1, P2, P3): BLOCKED, ... to ...; ..." (MergeReport) */
export function mergeReport(speaker: Speaker, done: MergeDone): string {
  const { say, places } = speaker;
  const taken = takenText(speaker, done.sums);
  return say('work.level.done.merge', {
    project: done.project, made: say(`work.level.done.${done.made}`), count: done.count, from: done.from.label, parts: partsText(done.lines), status: done.status,
    start: done.start ?? say('work.level.noDate'), end: done.end ?? say('work.level.noDate'), takes: taken === '' ? '' : say('work.level.done.takes', { taken }),
    checked: checkedText(speaker, done.totals), tasks: (done.subItems > 0 ? say('work.level.done.moved', { count: done.subItems }) : '') + done.staying,
    fate: say('work.level.done.fate', { many: capital(places.many(done.from)), fate: fateText(say, done.count - done.kept, done.kept), closed: done.kept > 0 ? say('work.level.done.closed') : '' }),
  });
}

export interface SplitDone {
  project: string; from: LevelDef; to: LevelDef; count: number; created: number; completed: number; restored: number; sums?: PastSums; firstShare: number; lastShare: number;
  subItems: number; staying: string; first?: LineRef; kept: boolean; totals?: LevelTotals;
}

/** "P-200: the project activity copied on 3 open PN Level(s) (2 created, 1 already there took their part); ..." (SplitReport) */
export function splitReport(speaker: Speaker, done: SplitDone): string {
  const { say, places } = speaker;
  const taken = takenText(speaker, done.sums);
  const shared = taken === '' ? '' : say('work.level.done.shared', { taken, amount: amountText(done.firstShare) })
    + (done.firstShare === done.lastShare ? '' : say('work.level.done.last', { amount: amountText(done.lastShare) }));
  return say('work.level.done.split', {
    project: done.project, one: places.one(done.from), count: done.count, to: done.to.label, created: done.created, shared, checked: checkedText(speaker, done.totals),
    existing: done.completed > 0 ? say('work.level.done.took', { count: done.completed }) : '', restoredCount: done.restored > 0 ? say('work.level.done.back', { count: done.restored }) : '',
    tasks: (done.subItems > 0 && done.first ? say('work.level.done.movedFirst', { count: done.subItems, line: places.line(done.first) }) : '') + done.staying,
    fate: say(done.kept ? 'work.level.done.keeps' : 'work.level.done.gone', { from: done.from.label }),
  });
}

/** "P-300: NOT converted, <why>. Its 2 activity(ies) stay as they are on ..." (RefusedReport) */
export const refusedReport = (speaker: Speaker, project: string, count: number, from: LevelDef, refusal: string): string =>
  speaker.say('work.level.done.refused', { project, count, refusal, where: speaker.places.where(from) });

export const reportHead = (speaker: Speaker, type: string, to: LevelDef, root: LevelDef, converted: number, refused: number): string =>
  speaker.say('work.level.done.head', { type, to: to.label, root: root.label, converted, refused, baseline: speaker.past?.untouched() ?? '' }).trim();

/** The line of the log of a deletion by change of level (LevelChangeLog, LeftDeletedLog). */
export function deletedLog(speaker: Speaker, input: { type: string; from: LevelDef; to: LevelDef; count: number; perProject: readonly string[]; levelChanges: boolean }): string {
  const { say, places } = speaker;
  return say(input.levelChanges ? 'work.level.log.deleted' : 'work.level.log.leftDeleted', {
    type: input.type, from: input.from.label, to: input.to.label, count: input.count, where: places.where(input.from, input.levelChanges),
    projects: input.perProject.length > 0 ? say('work.level.log.byProject', { list: input.perProject.join(', ') }) : '',
  });
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
