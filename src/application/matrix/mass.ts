// Use case: Mass Update (R-SMX-68..75) - the same values written to every
// record a selection of cells designates: lines, items or sub-items. The
// plan is read first (what changes, what is created, closed, reopened), the
// user confirms, and everything is written in ONE gesture.
import { textFromCell } from '../../domain/matrix/cells';
import { buildPlan, resolveSelection, type MassCell, type MassCellKind, type MassEntry, type MassPlan, type MassRecord, type MassSelection } from '../../domain/matrix/mass';
import { matrixRefusal } from '../../domain/matrix/messages';
import { PLAIN_WORDS, type MassFamily, type MassField } from '../../domain/matrix/options';
import { cellKey } from '../../domain/matrix/rows';
import { ok, refused, type GestureInfo, type Rec, type Result } from '../../domain/model/records';
import { readField, type DraftContext } from '../../domain/records';
import { parseDateEntry, type IsoDate } from '../../domain/util/dates';
import { clean, isBlank } from '../../domain/util/text';
import { parseLeadTime } from '../../domain/work/dates';
import { checkNewItem, checklistTitles } from '../../domain/work/items';
import { lineLabel, statusContext, subItemsOf, typeName } from '../../domain/work/model';
import { isClosed, reopenStatus, resolveStatus } from '../../domain/work/status';
import { FORM_COMMAND } from '../work/context';
import { typedEnd } from '../work/store-rules';
import { lineValues } from './edits';
import type { MatrixModel } from './model';

/** A selected cell, as the view names it. */
export interface MassPick {
  rowId: string;
  kind: MassCellKind;
  typeId?: string;
  title?: string;
  hidden?: boolean;
}

interface Target { entity: string; rec?: Rec; rowId: string; typeId?: string }

/** R-SMX-68, R-SMX-69: the family of the selection and its records. */
export function massSelection(model: MatrixModel, picks: readonly MassPick[]): MassSelection {
  const cells: MassCell[] = picks.map((pick) => {
    const hidden = pick.hidden === true;
    if (pick.kind === 'item') {
      const item = model.item(pick.rowId, pick.typeId ?? '');
      return { rowId: pick.rowId, kind: pick.kind, key: cellKey(pick.rowId, pick.typeId ?? ''), id: item?.id ?? '', hidden };
    }
    if (pick.kind === 'subItem') {
      const sub = model.subItem(pick.rowId, pick.typeId ?? '', pick.title ?? '');
      return { rowId: pick.rowId, kind: pick.kind, key: sub?.id ?? `${cellKey(pick.rowId, pick.typeId ?? '')}|${pick.title}`, id: sub?.id ?? '', hidden };
    }
    return { rowId: pick.rowId, kind: pick.kind, key: pick.rowId, id: pick.kind === 'total' ? '' : pick.rowId, hidden };
  });
  return resolveSelection(cells, model.ctx.root);
}

const entityOf = (model: MatrixModel, family: MassFamily): string =>
  family === 'line' ? model.ctx.level.entity : family === 'item' ? model.ctx.work.options.item.entity : model.ctx.work.options.subItems?.entity ?? '';

/** R-SMX-70: the fields offered for a family, those the entity really has. */
export function massFields(model: MatrixModel, family: MassFamily): MassField[] {
  const def = model.ctx.work.reader.entityDef(entityOf(model, family));
  return (model.ctx.options.mass[family] ?? []).filter((field) => def?.fields.some((candidate) => candidate.key === field.field));
}

/** The statuses a status field accepts, in the spelling of their list. */
export function massChoices(model: MatrixModel, family: MassFamily, field: MassField): string[] {
  const def = model.ctx.work.reader.entityDef(entityOf(model, family));
  const list = def?.fields.find((candidate) => candidate.key === field.field)?.list;
  return list ? model.ctx.work.lists.offered(list).map((value) => value.value) : [];
}

/** R-SMX-71: the value typed for a ticked field, read by the rule of its kind; a field of a line by the shared rule of its entity. */
export function checkMassField(model: MatrixModel, family: MassFamily, field: MassField, typed: unknown, append: boolean, entry: DraftContext & { noText?: string } = {}): Result<unknown> {
  const { work } = model.ctx;
  const text = clean(typed);
  const accepted = massChoices(model, family, field).join(', ');
  switch (field.kind) {
    case 'status': {
      if (text === '') return refused(matrixRefusal('MX_MASS_STATUS_EMPTY', { field: field.caption, accepted }));
      const def = work.reader.entityDef(entityOf(model, family));
      const list = def?.fields.find((candidate) => candidate.key === field.field)?.list ?? work.options.statusList;
      const status = resolveStatus({ lists: work.lists, list }, text);
      return status === undefined ? refused(matrixRefusal('MX_MASS_STATUS_UNKNOWN', { field: field.caption, value: text, accepted })) : ok(status);
    }
    case 'date': {
      if (text === '') return ok(null);
      const date = parseDateEntry(text, { monthFirst: entry.monthFirst });
      return date ? ok(date) : refused(matrixRefusal('MX_MASS_DATE', { field: field.caption, value: text }));
    }
    case 'lead': {
      if (text === '') return ok(null);
      const days = parseLeadTime(text, work.options.maxLeadTime);
      return days === null ? refused(matrixRefusal('MX_LEAD_INVALID')) : ok(days);
    }
    case 'comment': {
      if (append) return text === '' ? refused(matrixRefusal('MX_MASS_APPEND_EMPTY', { field: field.caption })) : ok(text);
      // The marker of an empty comment typed as a value is no comment (Smx_MassPlan.CheckField, Smx_Logic.CommentFromCell).
      const comment = textFromCell(text, { noText: entry.noText ?? PLAIN_WORDS.noText });
      return ok(comment === '' ? null : comment);
    }
    default: {
      const def = work.reader.entityDef(entityOf(model, family));
      if (!def) return ok(text === '' ? null : text);
      const read = readField(def, field.field, text, { lists: work.lists, ...entry });
      return read.ok ? ok(read.value) : refused({ code: read.problem.code, message: read.problem.message, params: read.problem.params, field: field.field });
    }
  }
}

export interface MassDraft {
  family: MassFamily;
  entries: MassEntry[];
  plan: MassPlan;
  targets: Target[];
}

/** R-SMX-73, R-SMX-74: what the ticked values would write on the records of the selection. Reads only. */
export function planMass(model: MatrixModel, selection: Extract<MassSelection, { ok: true }>, entries: readonly MassEntry[], createMissing: boolean): MassDraft {
  const { work, level } = model.ctx;
  const status = statusContext(work);
  const fields = work.options.item.fields;
  const sub = work.options.subItems;
  const types = work.options.types;
  const targets: Target[] = [];
  const records: MassRecord[] = selection.records.map((cell) => {
    const [, typeId = ''] = cell.key.split('|');
    const held = (rec: Rec | undefined): unknown[] => entries.map((entry) => rec?.[entry.field.field] ?? null);
    const line = { level, id: cell.rowId };
    if (selection.family === 'line') {
      const rec = work.reader.table(level.entity).get(cell.rowId);
      const statusField = model.ctx.sheet.statusField;
      targets.push({ entity: level.entity, rec, rowId: cell.rowId });
      return { label: lineLabel(work, line), exists: rec !== undefined, held: held(rec), closed: statusField !== undefined && model.closedOf(rec?.[statusField]) !== null, openSubItems: 0, createProblem: '' };
    }
    if (selection.family === 'item') {
      const rec = model.item(cell.rowId, typeId);
      const type = types ? work.reader.table(types.entity).get(typeId) : undefined;
      const row = work.reader.table(level.entity).get(cell.rowId);
      targets.push({ entity: work.options.item.entity, rec, rowId: cell.rowId, typeId });
      const open = rec
        ? subItemsOf(work, rec.id).filter((child) => sub && !isClosed(status, child[sub.fields.status])).length
        : checklistTitles(types?.fields.checklist ? type?.[types.fields.checklist] : '', types?.checklistSeparator).length;
      const problem = rec || !row ? null : checkNewItem(work, { ...lineValues(model.ctx, row), ...(fields.type ? { [fields.type]: typeId } : {}) });
      return {
        label: `${lineLabel(work, line)} - ${typeName(work, type)}`, exists: rec !== undefined, held: held(rec), closed: rec !== undefined && isClosed(status, rec[fields.status]),
        openSubItems: open, createProblem: problem?.message ?? '',
      };
    }
    const rec = sub ? work.reader.table(sub.entity).get(cell.id) : undefined;
    const parent = rec && sub ? work.reader.table(work.options.item.entity).get(clean(rec[sub.fields.parent])) : undefined;
    targets.push({ entity: sub?.entity ?? '', rec, rowId: cell.rowId });
    return {
      label: `${lineLabel(work, line)} - ${sub ? clean(rec?.[sub.fields.title]) : ''}`, exists: rec !== undefined, held: held(rec), closed: rec !== undefined && sub !== undefined && isClosed(status, rec[sub.fields.status]),
      openSubItems: 0, createProblem: '', parentClosed: parent !== undefined && isClosed(status, parent[fields.status]), parentId: parent?.id,
    };
  });
  const plan = buildPlan(selection.family, entries, records, createMissing, model.today, { isClosing: (value) => isClosed(status, value), maxText: model.ctx.options.massMaxText });
  return { family: selection.family, entries: [...entries], plan, targets };
}

export interface MassOutcome { records: number; writes: number; created: number }

// R-SMX-75: the order of the writes of one record: the date, the lead time, the status, the comment.
const ORDER: Record<string, number> = { date: 0, lead: 1, status: 2, list: 3, text: 3, comment: 4 };

/** R-SMX-75: writes a plan the user confirmed; one history entry. A record that vanished refuses the whole gesture. */
export function applyMass(model: MatrixModel, draft: MassDraft, gesture: GestureInfo): Result<MassOutcome> {
  const { work, level } = model.ctx;
  const status = statusContext(work);
  const fields = work.options.item.fields;
  const sub = work.options.subItems;
  const order = draft.entries.map((entry, at) => ({ entry, at })).sort((a, b) => (ORDER[a.entry.field.kind] ?? 3) - (ORDER[b.entry.field.kind] ?? 3));
  const item = draft.family === 'item';
  // R-SMX-75 (Smx_MassUpdate.WriteActivity): with a closing status chosen, the date is written alone - the status is the
  // user's choice, the date neither reopens the item nor clears its justification (Tst_Mass.TestClosingHeldWithDate).
  const closingChosen = item && draft.entries.some((entry) => entry.field.kind === 'status' && isClosed(status, entry.value));
  // R-SCH-26: a date without a lead time chosen keeps the start the item showed.
  const keepsStart = item && !draft.entries.some((entry) => entry.field.kind === 'lead');
  return model.ctx.services.store.tryTx(closingChosen ? { ...gesture, command: FORM_COMMAND } : gesture, (w) => {
    for (const step of draft.plan.steps) {
      const target = draft.targets[step.record - 1]!;
      const written = order.filter(({ at }) => step.writes[at]);
      if (step.create) {
        const row = w.table(level.entity).get(target.rowId);
        if (!row) throw w.refuse('MX_MASS_GONE', matrixRefusal('MX_MASS_GONE', { label: target.rowId }).message);
        const values: Record<string, unknown> = { ...lineValues(model.ctx, row), ...(fields.type ? { [fields.type]: target.typeId } : {}) };
        for (const { entry, at } of written) values[entry.field.field] = step.values[at];
        w.insert(target.entity, values);
        continue;
      }
      const rec = target.rec ? w.table(target.entity).get(target.rec.id) : undefined;
      if (!rec || w.isHidden(target.entity, rec.id)) {
        const gone = matrixRefusal('MX_MASS_GONE', { label: target.rec?.id ?? target.rowId });
        throw w.refuse(gone.code, gone.message, { params: gone.params });
      }
      let closing = false;
      let opens = false;
      for (const { entry, at } of written) {
        const value = step.values[at];
        const typedDate = keepsStart && entry.field.kind === 'date' && entry.field.field === fields.end && typeof value === 'string' && !isBlank(value);
        const patch: Record<string, unknown> = typedDate ? typedEnd(work, rec, value as IsoDate) : { [entry.field.field]: value };
        if (entry.field.kind === 'status') closing = isClosed(status, value);
        if (draft.family === 'subItem' && sub) {
          // R-SMX-74: a date reopens a closed sub-item, unless a closing status is written with it.
          const willClose = draft.entries.some((other, index) => other.field.kind === 'status' && step.writes[index] && isClosed(status, step.values[index]));
          if (entry.field.kind === 'date' && !isBlank(value) && !willClose) {
            opens = true;
            if (isClosed(status, rec[sub.fields.status])) patch[sub.fields.status] = reopenStatus(status);
          }
          if (entry.field.kind === 'status' && !closing) opens = true;
          // R-SMX-50 (Smx_Write.TaskEntry): a closing status, a cancellation too, stamps the completion date left empty.
          if (entry.field.kind === 'status' && closing && sub.fields.completedOn && isBlank(rec[sub.fields.completedOn])) patch[sub.fields.completedOn] = model.today;
        }
        w.update(target.entity, rec.id, patch);
      }
      if (draft.family === 'subItem' && sub && opens) {
        // A sub-item that lives again reopens its closed item.
        const parent = w.table(work.options.item.entity).get(clean(rec[sub.fields.parent]));
        if (parent && isClosed(status, parent[fields.status])) w.update(work.options.item.entity, parent.id, { [fields.status]: reopenStatus(status) });
      }
    }
    return { records: draft.plan.counts.records, writes: draft.plan.counts.writes, created: draft.plan.counts.created };
  });
}

type Say = (key: string, params?: Record<string, unknown>) => string;

/**
 * R-SMX-69 (Smx_MassPlan.SelectionText): the line that heads the form - what is selected, each count with its noun in the
 * singular or the plural, the cells without an item, the hidden rows ignored (said even when there is none).
 */
export function massHeadText(t: Say, family: MassFamily, counts: { records: number; empty: number; hiddenRows: number }): string {
  return t(`matrix.mass.head.${family}`, {
    count: counts.records,
    without: family === 'item' && counts.empty > 0 ? t('matrix.mass.withoutItem', { count: counts.empty }) : '',
    emptySubItems: family === 'subItem' && counts.empty > 0 ? t('matrix.mass.emptySubItems', { count: counts.empty }) : '',
    hidden: t('matrix.mass.hiddenRows', { count: counts.hiddenRows }),
  });
}

/** R-SMX-75 (Smx_MassPlan.ResultText): what was updated, with the noun of the family, every count in the singular or the plural. */
export function massResultText(t: Say, family: MassFamily, done: { records: number; writes: number; created: number }): string {
  return t(`matrix.mass.result.${family}`, { records: done.records, writes: done.writes, created: done.created > 0 ? t('matrix.mass.result.created', { count: done.created }) : '' });
}

/** How many records left as is are named; the others are counted. */
const MAX_LISTED = 10;

/** R-SMX-73, R-SMX-74 (Smx_MassPlan.ListText): the records left as is and why, under their heading; nothing without one. */
export function massRefusalLines(t: Say, refusals: MassPlan['refusals'], maxText?: number): string[] {
  if (refusals.length === 0) return [];
  const lines = refusals.slice(0, MAX_LISTED).map((refusal) => (refusal.code === 'TOO_LONG'
    ? t('matrix.mass.tooLong', { label: refusal.label, field: refusal.reason, max: maxText ?? '' })
    : t('matrix.mass.notCreated', { label: refusal.label, reason: refusal.reason })));
  return [t('matrix.mass.leftAsIs'), ...lines, ...(refusals.length > MAX_LISTED ? [t('matrix.mass.more', { count: refusals.length - MAX_LISTED })] : [])];
}

/** R-SMX-73 (Smx_MassPlan.NoChangeText): the plan writes nothing - the values already held, the cells left empty, the records left as is. */
export function massNothingText(t: Say, plan: Pick<MassPlan, 'refusals'> & { counts: Pick<MassPlan['counts'], 'unchanged' | 'skipped'> }, maxText?: number): string {
  const held = plan.refusals.length === 0 || plan.counts.unchanged > 0;
  const head = `${t(held ? 'matrix.mass.nothing' : 'matrix.mass.nothingAtAll')}${plan.counts.skipped > 0 ? ` ${t('matrix.mass.nothingSkipped', { count: plan.counts.skipped })}` : ''}`;
  const left = massRefusalLines(t, plan.refusals, maxText);
  return left.length > 0 ? `${head}\n\n${left.join('\n')}` : head;
}
