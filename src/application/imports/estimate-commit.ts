// Writes a structured import as ONE gesture of the history. In this order:
// the final content of the folder is composed in memory (the boxes) and every
// row validated before anything is written; the missing items are created,
// each through the rules of the store (what a form would refuse is refused
// here, and reported); then, in one transaction: the estimate of every item
// whose rows changed (the sum over EVERY folder of the project) and the cost
// that follows it, the rows of the folder, the folder registered as a
// document, the mappings remembered, the attribute values. Port of the
// Tracker's Imp_EceCommit (R-IMP-41..46, R-IMP-50, R-IMP-51, C-IMP-26).
import { countsInEstimate, groupedNames } from '../../domain/imports';
import { amountText, keyOfColumn } from '../../domain/imports/estimate-content';
import {
  addFolderName, addTotalRow, centsOf, costAction, entryActivityKey, entryCost, entryCostCategory, entryKey, entryProblem, estimateAction, folderKey, needsRelink,
  overrideLine, overrideSection, type ActivityTotal, type EstimateEntry,
} from '../../domain/imports/estimate-entries';
import { mappedId } from '../../domain/imports/estimate-general';
import type { InfoWrite } from '../../domain/imports/estimate-info';
import { EstimateResult } from '../../domain/imports/estimate-report';
import type { EstimateSession } from '../../domain/imports/estimate-session';
import { describeOptions } from '../../domain/imports/estimate-wizard';
import type { EstimateImportSpec } from '../../domain/imports/estimate-spec';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import { toCents } from '../../domain/util/money';
import { clean, normalizeCode } from '../../domain/util/text';
import { refusalText } from '../i18n/i18n';
import type { Writer } from '../ports/store';
import { EstimateWorld, type EstimateServices } from './estimate-world';

export interface EstimateOutcome { title: string; report: string; result: EstimateResult }

const cents = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Runs the import the last screen of a session describes; refused before anything is written when a row cannot be. */
export function commitEstimate(services: EstimateServices, spec: EstimateImportSpec, session: EstimateSession): Result<EstimateOutcome> {
  const { plan, info } = session;
  const world = new EstimateWorld(services, spec);
  const { say } = world;
  const { layout, model } = spec;
  const no = (code: string, params?: Record<string, unknown>): Result<EstimateOutcome> => refused({ code, message: say(code, params), params: params as Record<string, string> | undefined });
  if (!plan || !info) return no('EST_NOTHING_PLANNED');
  const { content } = plan;
  const boxes = session.checked;
  const result = new EstimateResult(say, layout);
  Object.assign(result, {
    project: plan.project, sourceFile: content.fileName, sheetName: content.sheetName, comparedWith: plan.describeMode(),
    optionsChecked: describeOptions(boxes.add, boxes.replace, boxes.remove, say), workEntries: plan.workEntries, genericEntries: plan.genericEntries,
    amountEntries: plan.amountEntries, projectAmountEntries: plan.projectAmountEntries, generalEntries: plan.generalEntries, partsCovered: plan.partsCovered,
    partsRefused: plan.refusedParts.size, columnsUsed: plan.columnsUsed, unmappedCount: plan.unmappedColumns.length, unmappedNames: plan.describeUnmapped(),
  });
  for (const warning of [...content.warnings, ...plan.warnings]) result.addWarning(warning);
  if (plan.mappedColumnCount() === 0) return no('EST_MAP_ONE_IMPORT');
  result.addWarning(plan.describeUpdateKept(boxes.replace, boxes.remove));
  const touched = new Set<string>();
  const finalRows = plan.composeFinalRows(boxes.add, boxes.replace, boxes.remove, touched, result);
  result.generalLines = plan.choices.reportLines(say);
  result.checkTotals(content.fileTotals, spec.totals ?? {});

  // Everything is validated before a single row is replaced.
  const project = world.projectRecord(plan.project);
  if (!project) return no('EST_PROBLEM_PROJECT');
  for (const row of finalRows) {
    if (normalizeCode(row.project) !== normalizeCode(plan.project)) return no('EST_ROW_OTHER_PROJECT', { key: entryKey(row), project: plan.project });
    if (folderKey(row.folder) !== folderKey(content.fileName)) return no('EST_ROW_OTHER_FOLDER', { key: entryKey(row), folder: content.fileName });
    const problem = entryProblem(row, layout, say);
    if (problem !== '') return no('EST_ROW_INVALID', { key: entryKey(row), problem });
  }
  // A row without a living item is linked again: its item joins the touched ones.
  const livingIds = new Set(world.items(plan.project).filter((item) => !item.deleted).map((item) => item.rec.id));
  for (const row of finalRows) {
    const key = entryActivityKey(row);
    if (!touched.has(key) && row.activity.trim() !== '' && plan.canRelink(row) && needsRelink(row.activityId, livingIds)) touched.add(key);
  }
  const estimateKeys = new Set(touched);
  for (const row of finalRows) if (!plan.staysAsIs(row)) estimateKeys.add(entryActivityKey(row));
  const group = (keys: ReadonlySet<string>): Map<string, EstimateEntry[]> => {
    const groups = new Map<string, EstimateEntry[]>();
    for (const row of finalRows) {
      const key = entryActivityKey(row);
      if (keys.has(key)) groups.set(key, [...(groups.get(key) ?? []), row]);
    }
    return groups;
  };
  const members = group(estimateKeys);
  const groups = group(touched);
  const others = new Map<string, ActivityTotal>();
  const folderIds = new Set(plan.folderRows.map((row) => row.id));
  for (const entry of world.entries(plan.project)) if (!folderIds.has(entry.id)) addTotalRow(others, entry, layout);

  const gesture = { label: spec.gesture ?? services.i18n.t('imports.gesture.import', { label: spec.label }) };
  const index = (): Map<string, Rec> => {
    const found = new Map<string, Rec>();
    for (const item of new EstimateWorld(services, spec).items(plan.project)) if (!item.deleted && !found.has(item.key)) found.set(item.key, item.rec);
    return found;
  };
  /** The type named `name`: the project step for a row without part, else the step of the part level; the other one only when alone. */
  const typeNamed = (name: string, projectRow: boolean): string => {
    const catalog = world.catalog();
    const wanted = name.trim().toLowerCase();
    // The active types first, then the whole catalogue.
    for (const rows of [[...catalog.names], services.store.table(model.type.entity).all().map((rec) => [rec.id, clean(rec[model.type.name])] as [string, string])]) {
      let fallback = '';
      for (const [id, typeName] of rows) {
        if (typeName.toLowerCase() !== wanted) continue;
        if (catalog.projectLevel.has(id) === projectRow) return id;
        if (fallback === '') fallback = id;
      }
      if (fallback !== '') return fallback;
    }
    return '';
  };
  const levelOf = (part: string): string => {
    const levels = world.levels(plan.project).filter((level) => !level.deleted && normalizeCode(level.part) === normalizeCode(part));
    const level = levels.find((candidate) => !candidate.closing);
    return level ? level.id : '';
  };

  let failure: Result<EstimateOutcome> | undefined;
  services.store.group(gesture, () => {
    // 1. The missing items, each through the rules of the store.
    const created = new Set<string>();
    const createdIds: string[] = [];
    const notCreated: Array<[string, string]> = [];
    let known = index();
    for (const [key, rows] of groups) {
      if (known.has(key)) continue;
      const first = rows[0]!;
      const type = typeNamed(first.activity, first.part.trim() === '');
      const level = first.part.trim() === '' ? '' : levelOf(first.part);
      // A project step never goes on a part, nor a step of the parts on the project; an inactive type receives nothing.
      const catalog = world.catalog();
      const possible = catalog.names.has(type) && catalog.projectLevel.has(type) === (first.part.trim() === '') && (first.part.trim() === '' || level !== '');
      const values: Record<string, unknown> = { [model.item.type]: type, [model.item.project]: project.id };
      if (level !== '') values[model.item.level] = level;
      if (model.item.sourceType) values[model.item.sourceType] = spec.source;
      if (model.item.sourceReference) values[model.item.sourceReference] = content.fileName;
      const written = possible ? services.store.tryTx(gesture, (w) => w.insert(model.item.entity, values).id) : undefined;
      if (written?.ok) { created.add(key); createdIds.push(written.value); result.activitiesCreated += 1; } else notCreated.push([first.activity.trim(), first.part.trim()]);
    }
    if (notCreated.length > 0) result.addWarning(say('EST_NOT_CREATED', { count: notCreated.length, names: groupedNames(notCreated) }));
    if (created.size > 0) known = index();

    // 2. Everything else at once.
    const ids = new Map<string, string>();
    const unestimated: Array<[string, string]> = [];
    const cleared: Array<[string, string]> = [];
    const negatives: Array<[string, string]> = [];
    const overrides: string[] = [];
    const written = services.store.tryTx(gesture, (w) => {
      const i = model.item;
      for (const key of estimateKeys) {
        const item = known.get(key);
        if (!item) continue;
        if (groups.has(key)) {
          if (!created.has(key)) result.activitiesLinked += 1;
          ids.set(key, item.id);
        }
        const rows = members.get(key) ?? [];
        let total = 0;
        let count = 0;
        let folders = '';
        for (const row of rows) {
          if (!countsInEstimate(entryCostCategory(row, layout), layout)) continue;
          total += entryCost(row, layout);
          count += 1;
          folders = addFolderName(folders, row.folder);
        }
        const other = others.get(key);
        if (other) {
          total += other.cost;
          count += other.rows;
          for (const folder of other.folders.split('; ')) folders = addFolderName(folders, folder);
        }
        const part = item[i.level] ? world.partNumberOf(w.table(model.level.entity).get(clean(item[i.level])) ?? item) : '';
        const typeName = world.typeName(item[i.type]);
        const action = estimateAction(count, clean(item[i.costSource]), spec.source);
        const oldEstimate = cents(item[i.estimate]);
        const newEstimate = action === 'write' ? centsOf(total) : action === 'clear' ? null : oldEstimate;
        const patch: Record<string, unknown> = {};
        if (action !== 'keep') {
          const change = costAction(oldEstimate, newEstimate, cents(item[i.cost]));
          const currency = clean(i.currency ? item[i.currency] : '') || clean(model.project.currency ? project[model.project.currency] : '');
          if (change.kind === 'kept') overrides.push(overrideLine(typeName, part, oldEstimate, newEstimate, cents(item[i.cost]), currency, say));
          else if (change.kind === 'follows') { patch[i.cost] = change.cost; result.costsFollowed += 1; }
          if (action === 'write') {
            result.estimatesWritten += 1;
            // An estimate that does not change is not written again: a re-import without change touches nothing.
            const same = oldEstimate === newEstimate && clean(item[i.costSource]) === spec.source && (!i.sourceReference || clean(item[i.sourceReference]) === folders);
            if (!same) {
              patch[i.estimate] = newEstimate;
              patch[i.costSource] = spec.source;
              if (i.sourceReference) patch[i.sourceReference] = folders;
            }
            if ((newEstimate ?? 0) < 0) negatives.push([typeName, `${part} (${amountText((newEstimate ?? 0) / 100)}${currency === '' ? '' : ` ${currency}`})`.trim()]);
          } else {
            patch[i.estimate] = null;
            patch[i.costSource] = null;
            cleared.push([typeName, part]);
          }
        } else if (rows.length > 0) unestimated.push([typeName, part]);
        if (Object.keys(patch).length > 0) w.update(i.entity, item.id, patch);
      }
      writeFolder(w, spec, project.id, plan.folderRows, finalRows, touched, ids);
      registerFolder(w, spec, project.id, content.fileName, plan.targetFolder, plan.isUpdate(), result, say);
      saveMappings(w, spec, session);
      for (const write of info.stage(boxes.add, boxes.replace, boxes.remove, result)) writeInfo(w, write);
    });
    if (!written.ok) {
      // All or nothing: the items created for an import that is refused leave with it.
      if (createdIds.length > 0) services.store.tryTx(gesture, (w) => { for (const id of createdIds) w.remove(model.item.entity, id); });
      failure = refused({ ...written.refusal, message: refusalText(services.i18n, written.refusal) });
      return;
    }
    if (unestimated.length > 0) result.addWarning(say('EST_UNESTIMATED', { count: unestimated.length, names: groupedNames(unestimated) }));
    if (negatives.length > 0) result.addWarning(say('EST_NEGATIVE', { count: negatives.length, names: groupedNames(negatives) }));
    result.overrideText = overrideSection(overrides, say);
    result.estimatesCleared = cleared.length;
    result.clearedNames = groupedNames(cleared);
  });
  if (failure) return failure;
  return ok({ title: result.title(), report: result.buildSummary(spec.outsideTotals ?? []), result });
}

function writeInfo(w: Writer, write: InfoWrite): void {
  const kind = w.entityDef(write.entity)?.fields.find((field) => field.key === write.field)?.kind;
  // A field that holds a text takes the number as the file writes it.
  const value = typeof write.value === 'number' && kind !== 'number' && kind !== 'integer' && kind !== 'money' && kind !== 'percent' ? String(write.value) : write.value;
  w.update(write.entity, write.id, { [write.field]: value });
}

/** The final rows over the rows of the folder: a row kept or replaced is changed in place, a new one added, the others removed. */
function writeFolder(w: Writer, spec: EstimateImportSpec, projectId: string, folderRows: readonly EstimateEntry[], finalRows: readonly EstimateEntry[], touched: ReadonlySet<string>, ids: ReadonlyMap<string, string>): void {
  const e = spec.model.entry;
  const money = w.entityDef(e.entity)?.fields.find((field) => field.key === e.value)?.kind === 'money';
  const kept = new Set<string>();
  // The rows that leave first: a row of the file may take the key of one that goes.
  const staying = new Set(finalRows.map((row) => row.id).filter((id) => id !== ''));
  for (const row of folderRows) if (row.id !== '' && !staying.has(row.id)) w.remove(e.entity, row.id);
  for (const row of finalRows) {
    const key = entryActivityKey(row);
    const item = touched.has(key) ? ids.get(key) ?? '' : row.activityId;
    const values: Record<string, unknown> = {
      [e.project]: projectId, [e.part]: row.part || null, [e.category]: row.category, [e.type]: row.type, [e.activity]: row.activity || null,
      [e.workCategory]: row.workCategory || null, [e.workType]: row.workType || null, [e.hours]: row.hours, [e.rate]: row.rate,
      [e.value]: row.value === null ? null : money ? toCents(row.value) : row.value, [e.sourceFile]: row.sourceFile, [e.importedOn]: row.importedOn,
      [e.item]: item === '' ? null : item, [e.folder]: row.folder, [e.scope]: row.scope || null, [e.cost]: entryCostCategory(row, spec.layout) || null,
    };
    if (row.id !== '' && !kept.has(row.id)) {
      kept.add(row.id);
      const before = w.table(e.entity).get(row.id);
      const patch = Object.fromEntries(Object.entries(values).filter(([field, value]) => (before?.[field] ?? null) !== (value ?? null)));
      if (Object.keys(patch).length > 0) w.update(e.entity, row.id, patch);
    } else w.insert(e.entity, values);
  }
}

/** R-IMP-50: the folder among the documents of the project, once; the reference of a folder updated by a file of another name takes that name. */
function registerFolder(w: Writer, spec: EstimateImportSpec, projectId: string, fileName: string, targetFolder: string, isUpdate: boolean, result: EstimateResult, say: EstimateWorld['say']): void {
  const r = spec.model.reference;
  if (!r || !w.entityDef(r.entity)) return;
  // Losing the trace is a defect of visibility, not of data: a catalogue without the kind of document is a warning.
  const kinds = w.entityDef(r.entity)?.fields.find((field) => field.key === r.kind)?.ref;
  if (kinds && !w.table(kinds).get(r.kindValue)) { result.addWarning(say('EST_REFERENCE_FAILED', { kind: r.kindValue })); return; }
  const own = w.table(r.entity).find(r.project, projectId).filter((rec) => clean(rec[r.kind]).toLowerCase() === r.kindValue.toLowerCase());
  const wanted = own.find((rec) => folderKey(clean(rec[r.number])) === folderKey(fileName));
  const updated = isUpdate ? own.find((rec) => folderKey(clean(rec[r.number])) === folderKey(targetFolder)) : undefined;
  if (wanted) {
    if (!updated) return;
    // The file already has its reference: the one of the folder it updated goes, its document kept when the remaining one has none.
    const linked = r.document ? clean(updated[r.document]) : '';
    if (r.document && linked !== '') {
      if (clean(wanted[r.document]) === '') w.update(r.entity, wanted.id, { [r.document]: linked });
      else if (clean(wanted[r.document]).toLowerCase() !== linked.toLowerCase()) result.addWarning(say('EST_REFERENCE_DOCUMENT', { folder: targetFolder, document: linked, file: fileName }));
    }
    w.remove(r.entity, updated.id);
  } else if (updated) w.update(r.entity, updated.id, { [r.number]: fileName });
  else {
    const values: Record<string, unknown> = { [r.kind]: r.kindValue, [r.number]: fileName, [r.status]: r.statusValue, [r.project]: projectId };
    if (r.source) values[r.source] = spec.source;
    w.insert(r.entity, values);
  }
}

/** R-IMP-51: one rule per column of the file (no type remembers "do not map"); of a folder opened again, only the mappings the user changed. */
function saveMappings(w: Writer, spec: EstimateImportSpec, session: EstimateSession): void {
  const m = spec.model.memory;
  if (!m || !w.entityDef(m.entity)) return;
  const { content } = session;
  const catalog = session.workspace.catalog();
  const rules = w.table(m.entity).all();
  const done = new Set<string>();
  for (const column of content.columns) {
    const key = keyOfColumn(column);
    const id = mappedId(column, session.mappings, catalog);
    if (done.has(key) || (key in content.rebuiltMappings && content.rebuiltMappings[key] === id)) continue;
    done.add(key);
    const rule = rules.find((rec) => keyOfColumn({ category: clean(rec[m.category]), type: clean(rec[m.type]) }) === key);
    if (!rule) w.insert(m.entity, { [m.category]: column.category, [m.type]: column.type, [m.target]: id === '' ? null : id });
    else if (clean(rule[m.target]) !== id) w.update(m.entity, rule.id, { [m.target]: id === '' ? null : id });
  }
}
