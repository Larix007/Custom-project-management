// The read model of a matrix view: its rows (R-SMX-02..05), its fixed columns
// (R-SMX-06..08), the type columns met (R-SMX-09..11), and what each cell
// shows in the mode served (R-SMX-18..25). Built from the store on demand:
// the view is redrawn when the workspace changes, there is no Refresh
// (R-SMX-15, R-SMX-16: nothing can be stale).
import { amountCell, closedWord, dateCell, deadlineCell, EMPTY, leadCell, subItemOwnsDate, textCell, type Closed, type Shown } from '../../domain/matrix/cells';
import { isTypeHidden, orderTypes, resolveLayout, subItemTitles } from '../../domain/matrix/columns';
import { modeByKey } from '../../domain/matrix/modes';
import type { FixedColumn, MatrixMode, MatrixWords } from '../../domain/matrix/options';
import { cellKey, levelRows, placeItems, rootRows } from '../../domain/matrix/rows';
import type { MatrixState } from '../../domain/matrix/view-state';
import { isDeleted } from '../../domain/data/deleted';
import type { Rec } from '../../domain/model/records';
import { parseNumber } from '../../domain/util/numbers';
import type { IsoDate } from '../../domain/util/dates';
import { clean } from '../../domain/util/text';
import { parseLeadTime } from '../../domain/work/dates';
import { isTypeActive, lineOf, statusContext, subItemsOf, typeLevel, typeName } from '../../domain/work/model';
import { isCancelled, isClosed } from '../../domain/work/status';
import { nextDeadline } from '../../domain/work/subitems';
import { budgetContext } from '../budget/context';
import { costCell, costTotal, isCostField, type CostCell } from '../budget/cost-cells';
import { todayOf } from '../work/context';
import type { MatrixContext } from './context';

export interface MatrixRow {
  id: string;
  record: Rec;
  /** The id of the root record (the project) the row belongs to. */
  rootId: string;
}

export interface StageInfo {
  id: string;
  name: string;
  color?: string;
}

export interface TypeColumn {
  typeId: string;
  name: string;
  stage?: StageInfo;
  sort: number | null;
  /** Titles of the sub-item columns of the type (R-SMX-11): its checklist, then those met; drawn when the view shows them. */
  subTitles: string[];
  defaultLead: number | null;
}

export interface ItemCell {
  item?: Rec;
  shown: Shown;
  /** The sub-item whose date the cell shows (deadline mode, R-SMX-19): an entry changes ITS date (R-SMX-45). */
  owner?: Rec;
}

export interface MatrixModel {
  ctx: MatrixContext;
  mode: MatrixMode;
  subItems: boolean;
  today: IsoDate;
  rows: MatrixRow[];
  fixed: FixedColumn[];
  /** The type columns drawn, in order; `allTypes` also holds those of hidden stages (they still count, R-SMX-10). */
  types: TypeColumn[];
  allTypes: TypeColumn[];
  stages: StageInfo[];
  /** Items whose line is not a row (R-SMX-05). */
  orphans: number;
  item(rowId: string, typeId: string): Rec | undefined;
  cell(rowId: string, typeId: string): ItemCell;
  subItem(rowId: string, typeId: string, title: string): Rec | undefined;
  subCell(rowId: string, typeId: string, title: string): { sub?: Rec; shown: Shown };
  /** R-SMX-12, R-SMX-24: the sum of the amounts of the row, hidden columns included; null for a row without item. */
  total(rowId: string): number | null;
  /** R-SMX-24: the note under the total ("(no rate: 2)"), or ''. */
  totalNote(rowId: string): string;
  /** R-SMX-22, R-SMX-23: the cost of the item of a cell as the budget counts it, when the mode shows the cost the budget is computed from. */
  cost(rowId: string, typeId: string): CostCell | undefined;
  closedOf(status: unknown): Closed;
}

export interface BuildOptions {
  /** The project shown; the rows are its lines unless the state asks for every root. */
  projectId?: string;
  /** Also the active types of the level no item uses yet, so that typing in their column creates the first one. */
  emptyTypes?: boolean;
}

const living = (ctx: MatrixContext, entity: string): Rec[] =>
  ctx.work.reader.table(entity).all().filter((rec) => !isDeleted(rec) && !ctx.work.reader.isHidden(entity, rec.id));

/** R-SMX-02..04: the rows of the sheet, without the deleted records. */
export function matrixRows(ctx: MatrixContext, state: Pick<MatrixState, 'scope'>, projectId?: string): MatrixRow[] {
  const { work, level, sheet } = ctx;
  const one = state.scope === 'project' && projectId !== undefined;
  if (ctx.root) {
    const roots = living(ctx, level.entity).filter((rec) => !one || rec.id === projectId);
    const below = work.levels.find((candidate) => candidate.parent === level.key);
    const parents = below?.parentField ? living(ctx, below.entity).map((line) => clean(line[below.parentField!])) : [];
    const closed = (rec: Rec): boolean =>
      sheet.statusField !== undefined && sheet.statusList !== undefined && isClosed({ lists: work.lists, list: sheet.statusList }, rec[sheet.statusField]);
    // A project that is shown on its own page is listed even closed and without line.
    return rootRows(roots, parents, one ? () => false : closed).map((record) => ({ id: record.id, record, rootId: record.id }));
  }
  const lines = living(ctx, level.entity).filter((rec) => !one || !level.parentField || rec[level.parentField] === projectId);
  return levelRows(lines, { requires: sheet.requires, uniqueBy: sheet.uniqueBy, parentField: level.parentField })
    .map((record) => ({ id: record.id, record, rootId: level.parentField ? clean(record[level.parentField]) : record.id }));
}

export function buildMatrix(ctx: MatrixContext, state: MatrixState, words: MatrixWords, build: BuildOptions = {}): MatrixModel {
  const { work, options, sheet, level } = ctx;
  const fields = work.options.item.fields;
  const status = statusContext(work);
  const mode = modeByKey(options.modes, state.mode);
  const subItems = state.subItems && work.options.subItems !== undefined && !mode.withoutSubItems;
  const rows = matrixRows(ctx, state, build.projectId);
  const rowIds = new Set(rows.map((row) => row.id));
  const closedOf = (value: unknown): Closed => (isCancelled(status, value) ? 'cancelled' : isClosed(status, value) ? 'done' : null);

  // R-SMX-05: the items of the level, one per row and type.
  const items = living(ctx, work.options.item.entity)
    .filter((item) => (!fields.parent || clean(item[fields.parent]) === '') && lineOf(work, item)?.level.key === level.key);
  const typeOf = (item: Rec): string => (fields.type ? clean(item[fields.type]) : '');
  // Only an item whose line is a row of NO scope of the sheet is "not shown": those of another project are elsewhere.
  const sheetRowIds = state.scope === 'project' && build.projectId !== undefined
    ? new Set(matrixRows(ctx, { scope: 'all' }).map((row) => row.id).concat([...rowIds])) : rowIds;
  const placed = placeItems(items, (item) => lineOf(work, item)!.id, typeOf, rowIds, sheetRowIds);

  // The stages, and the types met (R-SMX-09), with the active ones of the level when asked.
  const stageOptions = work.options.stages;
  const stages: StageInfo[] = stageOptions ? living(ctx, stageOptions.entity).map((rec) => ({
    id: rec.id, name: clean(rec[stageOptions.fields.name]) || rec.id, color: stageOptions.fields.color ? clean(rec[stageOptions.fields.color]) || undefined : undefined,
  })) : [];
  const stageById = new Map(stages.map((stage) => [stage.id.toLowerCase(), stage]));
  const types = work.options.types;
  const met = new Set<string>();
  // Met on the SHEET, not on the rows of the project shown: the columns stay the same from one project to the next, as on the original sheet.
  for (const item of items) if (sheetRowIds.has(lineOf(work, item)!.id)) met.add(typeOf(item));
  const typeRecs = types ? work.reader.table(types.entity).all().filter((type) => typeLevel(work, type)?.key === level.key
    && (met.has(type.id) || (build.emptyTypes === true && isTypeActive(work, type)))) : [];

  // The sub-items of each item, read once.
  const subsOf = new Map<string, Rec[]>();
  const subs = (itemId: string): Rec[] => {
    let list = subsOf.get(itemId);
    if (!list) {
      list = subItemsOf(work, itemId);
      subsOf.set(itemId, list);
    }
    return list;
  };
  const sub = work.options.subItems;
  const titleOf = (rec: Rec): string => (sub ? clean(rec[sub.fields.title]) : '');
  const metTitles = new Map<string, string[]>();
  if (sub) {
    for (const [key, item] of placed.byCell) {
      const typeId = key.slice(key.indexOf('|') + 1);
      const list = metTitles.get(typeId) ?? [];
      for (const rec of subs(item.id)) list.push(titleOf(rec));
      metTitles.set(typeId, list);
    }
  }
  const separator = types?.checklistSeparator ?? '|';
  const allTypes: TypeColumn[] = orderTypes(typeRecs.map((type) => {
    const stage = types?.fields.stage ? stageById.get(clean(type[types.fields.stage]).toLowerCase()) : undefined;
    const checklist = types?.fields.checklist ? clean(type[types.fields.checklist]).split(separator) : [];
    return {
      id: type.id, typeId: type.id, name: typeName(work, type), stage, stageId: stage?.id ?? '',
      sort: types?.fields.sort ? parseNumber(type[types.fields.sort]) : null,
      subTitles: sub ? subItemTitles(checklist, metTitles.get(type.id) ?? []) : [],
      defaultLead: types?.fields.defaultLeadTime ? parseLeadTime(type[types.fields.defaultLeadTime], work.options.maxLeadTime) : null,
    };
  })).map(({ id: _id, stageId: _stageId, ...column }) => column);
  const defaultLead = new Map(allTypes.map((type) => [type.typeId, type.defaultLead]));

  const modeField = mode.field ? (fields as unknown as Record<string, string | undefined>)[mode.field] ?? mode.field : '';
  const subEnd = sub?.fields.end;
  // The cost the budget is computed from is shown as the budget counts it (converted, locked when it is not typed here).
  const budgetCtx = mode.kind === 'amount' ? budgetContext(ctx.services, work.reader) : undefined;
  const budget = budgetCtx && isCostField(budgetCtx, modeField) ? budgetCtx : undefined;
  const costs = new Map<string, CostCell>();
  const costOf = (item: Rec): CostCell | undefined => {
    if (!budget) return undefined;
    let cost = costs.get(item.id);
    if (!cost) costs.set(item.id, (cost = costCell(budget, item)));
    return cost;
  };
  const fill = (template: string, codes: string): string => template.replace('{codes}', codes);
  const cell = (rowId: string, typeId: string): ItemCell => {
    const item = placed.byCell.get(cellKey(rowId, typeId));
    if (!item) return { shown: EMPTY };
    const closed = closedOf(item[fields.status]);
    switch (mode.kind) {
      case 'deadline': {
        const date = sub ? nextDeadline(work, item.id) : null;
        const own = typeof item[fields.end] === 'string' ? (String(item[fields.end]).slice(0, 10) as IsoDate) : null;
        const owner = !closed && subEnd && subItemOwnsDate(date, own)
          ? subs(item.id).find((rec) => !isClosed(status, rec[sub!.fields.status]) && String(rec[subEnd] ?? '').slice(0, 10) === date) : undefined;
        return { item, shown: deadlineCell(closed, item[fields.end], date, words), owner };
      }
      case 'text': return { item, shown: textCell(closed, item[modeField], words) };
      case 'lead': {
        const own = fields.leadTime ? item[fields.leadTime] : undefined;
        return { item, shown: leadCell(closed, own, parseLeadTime(own, work.options.maxLeadTime), defaultLead.get(typeId) ?? null) };
      }
      case 'amount': {
        const cost = costOf(item);
        if (!cost) return { item, shown: amountCell(closed, item[modeField]) };
        // R-SMX-22, R-SMX-23: what the item brings to the budget of its project, its state and the note under it.
        const word = cost.closed ? closedWord(cost.closed, words) : '';
        if (cost.value === null) return { item, shown: { value: fill(words.noRate ?? 'no rate ({codes})', cost.noRate.join(', ')), state: 'locked' } };
        const note = cost.state === 'converted' ? `(${[cost.currency, word].filter((part) => part !== '').join(', ')})` : cost.state === 'closed' ? `(${word})` : '';
        return { item, shown: { value: cost.value, ...(cost.state === 'editable' ? {} : { state: cost.state === 'converted' ? 'converted' as const : cost.state === 'closed' ? cost.closed! : 'locked' as const }), ...(note === '' ? {} : { note }) } };
      }
      default: return { item, shown: dateCell(closed, item[fields.end], words) };
    }
  };
  const subItem = (rowId: string, typeId: string, title: string): Rec | undefined => {
    const item = placed.byCell.get(cellKey(rowId, typeId));
    return item ? subs(item.id).find((rec) => titleOf(rec).toLowerCase() === title.toLowerCase()) : undefined;
  };

  return {
    ctx, mode, subItems, today: todayOf(ctx.services, work), rows, stages, orphans: placed.orphans,
    fixed: resolveLayout(options, sheet, state.layout),
    types: allTypes.filter((type) => !isTypeHidden(type.stage?.id ?? '', state.hiddenStages)), allTypes,
    item: (rowId, typeId) => placed.byCell.get(cellKey(rowId, typeId)),
    cell, subItem, closedOf,
    subCell(rowId, typeId, title) {
      const found = subItem(rowId, typeId, title);
      if (!found || !sub) return { shown: EMPTY };
      const closed = closedOf(found[sub.fields.status]);
      // R-SMX-25: a sub-item has a date and a text; no lead time, no amount.
      if (mode.kind === 'text') return { sub: found, shown: textCell(closed, found[modeField], words) };
      if (mode.kind === 'lead' || mode.kind === 'amount') return { sub: found, shown: EMPTY };
      return { sub: found, shown: dateCell(closed, subEnd ? found[subEnd] : null, words) };
    },
    cost: (rowId, typeId) => { const item = placed.byCell.get(cellKey(rowId, typeId)); return item ? costOf(item) : undefined; },
    totalNote(rowId) {
      if (!budget) return '';
      const noRate = costTotal(allTypes.map((type) => placed.byCell.get(cellKey(rowId, type.typeId))).filter((item): item is Rec => item !== undefined).map((item) => costOf(item)!)).noRate;
      return noRate > 0 ? fill(words.noRateCount ?? '(no rate: {codes})', String(noRate)) : '';
    },
    total(rowId) {
      if (budget) return costTotal(allTypes.map((type) => placed.byCell.get(cellKey(rowId, type.typeId))).filter((item): item is Rec => item !== undefined).map((item) => costOf(item)!)).value;
      let sum = 0;
      let count = 0;
      for (const type of allTypes) {
        const item = placed.byCell.get(cellKey(rowId, type.typeId));
        if (!item) continue;
        count += 1;
        const amount = item[modeField];
        if (typeof amount === 'number' && Number.isFinite(amount)) sum += amount;
      }
      return count === 0 ? null : sum;
    },
  };
}

/** A title of the checklist may have a column again as soon as an item carries it: a saved view keeps its place. */
const titlesKnown = (checklist: readonly string[], met: readonly string[]): string[] => subItemTitles(checklist, [...met, ...checklist]);

/** Every type column a saved view of the sheet may name, whatever the rows shown: the types of the level and the sub-item titles known for each. */
export function knownTypeColumns(ctx: MatrixContext): { typeId: string; subTitles: string[] }[] {
  const { work, level } = ctx;
  const types = work.options.types;
  const sub = work.options.subItems;
  if (!types) return [];
  const typeField = work.options.item.fields.type;
  const met = new Map<string, string[]>();
  if (sub && typeField) {
    const items = work.reader.table(work.options.item.entity);
    for (const rec of work.reader.table(sub.entity).all()) {
      const type = clean(items.get(clean(rec[sub.fields.parent]))?.[typeField]);
      if (type !== '') met.set(type, [...(met.get(type) ?? []), clean(rec[sub.fields.title])]);
    }
  }
  return work.reader.table(types.entity).all().filter((type) => typeLevel(work, type)?.key === level.key).map((type) => ({
    typeId: type.id,
    subTitles: sub ? titlesKnown(types.fields.checklist ? clean(type[types.fields.checklist]).split(types.checklistSeparator ?? '|') : [], met.get(type.id) ?? []) : [],
  }));
}
