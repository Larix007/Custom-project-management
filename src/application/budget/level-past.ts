// R-SCH-57, R-SCH-58: the budget side of a change of level (Ref_LevelPast.bas):
// the past of an old item read from its forecast, its typed entries and the
// journal of corrections; the values that keep it closed with its past; the
// window of a new item started at the current month. Plugged into the
// conversion of the work items at installation (`levelPastHookOf`).
import {
  baselineSentence, boundWindow, commentsWithLine, cutCost, hasPast, isKept, keptNote, laterEnd, leadFromMonth, pastEnd, pastText, reopenedLine, takenText, targetNote,
  targetRefusal, textLeadBlocks, textLeadRefusal, thisMonth, totalsText, type PastWords,
} from '../../domain/budget/level-past';
import type { Rec } from '../../domain/model/records';
import { parseDate, type IsoDate } from '../../domain/util/dates';
import { isBlank, textOf } from '../../domain/util/text';
import type { Cents } from '../../domain/util/money';
import { defaultLeadOf, itemLabel, statusContext, type WorkContext } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import type { LevelPastHook, LevelTotals } from '../work/level-past';
import { levelSayOf } from '../work/level-say';
import { todayOf } from '../work/context';
import { budgetContext, type BudgetContext, type BudgetServices } from './context';
import { kindOfItem } from './forecast';
import { isDerivedRec, natureOf } from './ledger';

type Services = BudgetServices;
const cents = (value: unknown): Cents | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** The hook of the conversion for this workspace; undefined when its budget computes no forecast. */
export function levelPastHookOf(services: Services): LevelPastHook | undefined {
  const options = budgetContext(services)?.options;
  const forecast = options?.forecast;
  if (!options || !forecast) return undefined;
  // The nouns of the sentences are the labels of the workspace (an "activity", "Activity Types"): the engine names none.
  const work = budgetContext(services)?.work;
  const itemDef = work ? services.store.entityDef(work.options.item.entity) : undefined;
  const typesDef = work?.options.types ? services.store.entityDef(work.options.types.entity) : undefined;
  const say = levelSayOf(services);
  const words: PastWords = {
    say,
    head: forecast.levelPast?.noteHead, completed: forecast.levelPast?.completed, cancelled: forecast.levelPast?.cancelled,
    item: itemDef?.label.toLowerCase(), items: itemDef?.labelPlural?.toLowerCase(), types: typesDef?.labelPlural,
  };
  const budget = (work: WorkContext): BudgetContext => budgetContext(services, work.reader)!;
  const month = (work: WorkContext): IsoDate => thisMonth(todayOf(services, work));
  const leadOf = (work: WorkContext, item: Record<string, unknown>): unknown => (work.options.item.fields.leadTime ? item[work.options.item.fields.leadTime] : undefined);
  const cut = (work: WorkContext, item: Rec) => {
    const ctx = budget(work);
    const fields = work.options.item.fields;
    return cutCost({
      counts: !isCancelled(statusContext(work), item[fields.status]), cost: cents(item[forecast.fields.cost]), kind: kindOfItem(ctx, item) === 'manual' ? 'even' : kindOfItem(ctx, item),
      end: item[fields.end], lead: leadOf(work, item), defaultLead: defaultLeadOf(work, item), countsRemainingDays: forecast.countsRemainingDays,
    }, month(work));
  };
  const hook: LevelPastHook = {
    costField: forecast.fields.cost,
    isKept: (work, item) => isKept(statusContext(work), item[work.options.item.fields.status], work.options.item.fields.comments ? item[work.options.item.fields.comments] : '', words),
    isManual: (work, item) => kindOfItem(budget(work), item) === 'manual',
    ownPast: (work, item) => cut(work, item).past,
    pastOf(work, item) {
      const ctx = budget(work);
      const { past, converted } = cut(work, item);
      const { ledger, corrections } = ctx.options;
      const itemDimension = ledger.dimensions.find((dimension) => dimension.kind === 'item');
      let lines = 0;
      let actual = 0;
      let baseline = 0;
      if (itemDimension) {
        const shown = shownSnapshot(ctx, item);
        for (const rec of ctx.reader.table(ledger.entity).find(itemDimension.field, item.id)) {
          if (isDerivedRec(ctx, rec)) continue;
          const nature = natureOf(ctx, rec[ledger.fields.scenario]);
          if (nature === 'computed') continue;
          lines++;
          const amount = typeof rec[ledger.fields.amount] === 'number' ? rec[ledger.fields.amount] as number : 0;
          if (nature === 'snapshot') { if (!ledger.fields.version || textOf(rec[ledger.fields.version]) === shown) baseline += amount; } else actual += amount;
        }
      }
      const journalField = itemDimension && corrections ? corrections.fields.dimensions[itemDimension.key] : undefined;
      const corrected = !!(corrections && journalField && ctx.reader.entityDef(corrections.entity)
        && ctx.reader.table(corrections.entity).all().some((rec) => textOf(rec[journalField]) !== '' && textOf(rec[journalField]) === journalLabel(ctx, item)));
      return { past, converted, actual, baseline, recorded: lines > 0, kept: hasPast(lines, corrected, past) };
    },
    sourceRefusal(work, item, place, past, splitting) {
      if (splitting && hook.isManual(work, item)) return say('work.level.no.manual');
      if (!past.kept || past.converted === 0) return '';
      const fields = work.options.item.fields;
      return textLeadBlocks(item[fields.end], leadOf(work, item), defaultLeadOf(work, item), month(work)) ? textLeadRefusal(place, leadOf(work, item), month(work), words) : '';
    },
    targetRefusal(work, target, place, converted, splitting, fillFrom) {
      const fields = work.options.item.fields;
      const kept = hook.isKept(work, target);
      if (splitting && kept && isCancelled(statusContext(work), target[fields.status])) return targetRefusal(place, true, 0, month(work), words);
      if (converted !== 0 || kept) {
        const own = cut(work, target).past;
        if (own !== 0) return targetRefusal(place, false, own, month(work), words);
      }
      if (converted === 0) return '';
      const end = isBlank(target[fields.end]) && fillFrom ? fillFrom[fields.end] : target[fields.end];
      const lead = isBlank(leadOf(work, target)) && fillFrom ? leadOf(work, fillFrom) : leadOf(work, target);
      return textLeadBlocks(end, lead, defaultLeadOf(work, target), month(work)) ? textLeadRefusal(place, lead, month(work), words) : '';
    },
    keepSource(work, item, past, targets) {
      const fields = work.options.item.fields;
      const status = statusContext(work);
      const before = item[fields.status];
      const closesNow = !isClosed(status, before);
      const cutting = past.converted !== 0;
      const values: Record<string, unknown> = {};
      const current = month(work);
      if (closesNow) {
        values[fields.status] = status.lists.withRole(status.list, 'done')[0]?.value ?? before;
        if (fields.completedOn) values[fields.completedOn] = pastEnd(current);
      }
      if (cutting) values[hook.costField] = past.past;
      if (closesNow || cutting) {
        const bound = boundWindow(item[fields.end], leadOf(work, item), defaultLeadOf(work, item), current);
        if (bound) {
          values[fields.end] = bound.end;
          if (fields.leadTime) values[fields.leadTime] = bound.lead;
          if (fields.start) {
            const stored = parseDate(item[fields.start]);
            if (stored) { if (stored > bound.end) values[fields.start] = bound.end; } else if (closesNow) values[fields.start] = bound.start;
          }
        }
      }
      if (fields.comments) {
        values[fields.comments] = commentsWithLine(item[fields.comments], keptNote(status, targets, before, { actual: past.actual, baseline: past.baseline, past: past.past }, current, words), true, work.options.maxComments);
      }
      return values;
    },
    startAtMonth(work, target, later) {
      const fields = work.options.item.fields;
      if (!fields.leadTime) return {};
      const values: Record<string, unknown> = {};
      const current = month(work);
      const fallback = defaultLeadOf(work, target);
      let end = target[fields.end];
      const moved = laterEnd(end, target[fields.leadTime], fallback, later, current);
      if (moved) { end = moved; values[fields.end] = moved; }
      const lead = leadFromMonth(end, target[fields.leadTime], fallback, current);
      if (lead !== null) values[fields.leadTime] = lead;
      return values;
    },
    reopen(work, target, statusText) {
      const comments = work.options.item.fields.comments;
      return comments ? { [comments]: commentsWithLine(target[comments], reopenedLine(statusText, words), true, work.options.maxComments) } : {};
    },
    targetNote: (sources, count, sums) => targetNote(month(budgetWork(services)), sources, count, sums, words),
    taken: (converted) => takenText(converted, month(budgetWork(services)), words),
    stays: (sums, merging, places) => pastText(sums.kept, merging, { actual: sums.actual, baseline: sums.baseline, past: sums.past }, places, words),
    untouched: () => baselineSentence(words),
    totals(work, items) {
      const totals: LevelTotals = { forecast: 0, actual: 0, baseline: 0 };
      for (const item of items) {
        const own = hook.pastOf(work, item);
        totals.forecast += own.past + own.converted;
        totals.actual += own.actual;
        totals.baseline += own.baseline;
      }
      return totals;
    },
    totalsText: (totals) => totalsText(totals, words),
  };
  return hook;
}

const budgetWork = (services: Services): WorkContext => budgetContext(services)!.work!;

/** The version of the snapshot scenario the budget shows for the project of the item: the draft, else the one in force, else none. */
function shownSnapshot(ctx: BudgetContext, item: Rec): string {
  const field = ctx.options.ledger.fields.version;
  const def = field ? ctx.reader.entityDef(ctx.options.ledger.entity)?.fields.find((candidate) => candidate.key === field) : undefined;
  const entity = def?.ref ? ctx.reader.entityDef(def.ref) : undefined;
  if (!entity) return '';
  const status = entity.fields.find((candidate) => candidate.list && ctx.lists.withRole(candidate.list, 'current').length > 0);
  const parents = entity.parent === undefined ? [] : Array.isArray(entity.parent) ? entity.parent : [entity.parent];
  const projectId = textOf(item[ctx.options.ledger.fields.project] ?? '') || textOf(item[ctx.work?.levels[0]?.workItemField ?? ''] ?? '');
  const versions = ctx.reader.table(entity.key).all().filter((rec) => parents.length === 0 || rec[parents[0]!.field] === projectId);
  const has = (role: string) => versions.find((rec) => !!status?.list && ctx.lists.hasRole(status.list, rec[status.key], role));
  return (has('draft') ?? has('current'))?.id ?? '';
}

/** How the journal of corrections names an item (the label it stores in the place of the item). */
function journalLabel(ctx: BudgetContext, item: Rec): string {
  const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.kind === 'item');
  return dimension && ctx.work ? itemLabel(ctx.work, item) : '';
}
