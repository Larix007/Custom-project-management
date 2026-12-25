// What an estimate WOULD do to its folder, computed before anything is
// written. Every row lands in one pile: to add (the file gives it, the folder
// has not), to replace (both have it and it differs), unchanged, to remove
// (the folder has it in a mapped column, for an accepted part, and the file
// no longer gives it), untouched (an unmapped column, a refused part, a
// deleted activity: never replaced, never removed). Port of the Tracker's
// Imp_EcePlan (R-IMP-36..40, R-IMP-42, F-IMP-10).
import { normalizeCode } from '../util/text';
import { groupedNames } from './diff';
import { columnCostCategory, countsInEstimate, sameFolder, type ImportMode } from './estimate';
import {
  amountInTable, amountOf, columnHoursTotal, columnLabel, hasHours, hoursOf, isRequired, keyOfColumn, labelOfColumn,
  type EstimateColumn, type EstimateContent, type EstimateSetup, type WorkRow,
} from './estimate-content';
import {
  addedAndRemoved, describeEntry, describeRemoval, describeReplacement, entriesDiffer, entryActivityKey, entryCost, entryCostCategory, entryIsAmount, entryIsWork,
  entryKey, modeText, newEntry, type EstimateEntry,
} from './estimate-entries';
import { EstimateChoices, mappedId, type Mappings, type TypeCatalog } from './estimate-general';
import type { EstimateResult } from './estimate-report';

/** A level of the project (the record a part is worked under), as the plan reads it. */
export interface WorldLevel { part: string; status: string; closing: boolean; deleted: boolean; deletedPhrase: string }

export interface PlanWorld {
  /** The rows the target folder already has, in table order (id = their record). */
  folderRows: EstimateEntry[];
  /** The levels of the project, in table order. */
  levels: WorldLevel[];
  /** Activity key -> its label, for the deleted activities no living one replaces. */
  deletedActivities: Map<string, string>;
  /** The stamp the rows of this import carry. */
  now: string;
  /** The scope of a new folder. */
  defaultScope: string;
}

export interface PlanInput {
  content: EstimateContent;
  project: string;
  mappings: Mappings;
  catalog: TypeCatalog;
  /** The folder the file is compared with ('' = its own). */
  targetFolder?: string;
  mode: ImportMode;
  choices?: EstimateChoices;
  world: PlanWorld;
  setup: EstimateSetup;
}

export class EstimatePlan {
  readonly content: EstimateContent;
  readonly project: string;
  readonly targetFolder: string;
  readonly mode: ImportMode;
  readonly choices: EstimateChoices;
  readonly mappings: Mappings;
  readonly catalog: TypeCatalog;
  readonly setup: EstimateSetup;
  scope = '';
  readonly refusedParts = new Map<string, string>();
  readonly refusedLabels = new Map<string, string>();
  readonly unmappedColumns: string[] = [];
  readonly rowsToAdd: EstimateEntry[] = [];
  readonly rowsToReplace: EstimateEntry[] = [];
  readonly replacedRows: EstimateEntry[] = [];
  readonly rowsUnchanged: EstimateEntry[] = [];
  readonly rowsToRemove: EstimateEntry[] = [];
  readonly rowsUntouched: EstimateEntry[] = [];
  readonly folderRows: EstimateEntry[];
  readonly warnings: string[] = [];
  readonly refusedActivities: Map<string, string>;
  workEntries = 0;
  genericEntries = 0;
  amountEntries = 0;
  projectAmountEntries = 0;
  generalEntries = 0;
  partsCovered = 0;
  columnsUsed = 0;
  private readonly deletedParts = new Set<string>();
  private readonly statuses = new Map<string, { status: string; closing: boolean }>();
  private readonly mappedColumns = new Set<string>();
  private readonly headerColumns = new Set<string>();
  private readonly refusedHits = new Set<string>();

  constructor(input: PlanInput) {
    this.content = input.content;
    this.project = input.project.trim();
    this.targetFolder = (input.targetFolder ?? '').trim() || input.content.fileName;
    this.mode = input.mode;
    this.choices = input.choices ?? new EstimateChoices();
    this.mappings = input.mappings;
    this.catalog = input.catalog;
    this.setup = input.setup;
    this.refusedActivities = input.world.deletedActivities;
    this.warnings.push(...this.choices.notes);
    // The rows of a folder updated by a file of another name take that name, so that they match the rows of the file.
    this.folderRows = input.world.folderRows.map((row) => (this.isUpdate() ? { ...row, folder: this.content.fileName } : { ...row }));
    this.scope = this.folderRows.find((row) => row.scope.trim() !== '')?.scope.trim().toUpperCase() ?? input.world.defaultScope;
    this.findRefusedParts(input.world.levels);
    this.reportRefusedParts();
    this.collectMappedColumns();
    this.classify(this.normalize(input.world.now));
    this.reportRefusedActivities();
  }

  private get say() { return this.setup.say; }
  private get layout() { return this.setup.layout; }

  existingRowCount(): number { return this.replacedRows.length + this.rowsUnchanged.length + this.rowsToRemove.length + this.rowsUntouched.length; }
  hasExistingRows(): boolean { return this.existingRowCount() > 0; }
  fileRowCount(): number { return this.rowsToAdd.length + this.rowsToReplace.length + this.rowsUnchanged.length; }
  mappedColumnCount(): number { return this.content.columns.length - this.unmappedColumns.length; }
  /** True when the file updates the folder of another file. */
  isUpdate(): boolean { return !sameFolder(this.content.fileName, this.targetFolder); }
  describeMode(): string { return modeText(this.mode, this.content.fileName, this.targetFolder, this.say); }
  isPartRefused(part: string): boolean { return part.trim() !== '' && this.refusedParts.has(normalizeCode(part)); }
  mappedId(column: Pick<EstimateColumn, 'category' | 'type'>): string { return mappedId(column, this.mappings, this.catalog); }

  /** A row that stays exactly as it is, its activity too: its activity is deleted, or its part has no living active level. */
  staysAsIs(entry: EstimateEntry): boolean {
    if (this.refusedActivities.has(entryActivityKey(entry))) return true;
    if (entry.part.trim() === '') return false;
    const key = normalizeCode(entry.part);
    return this.refusedParts.has(key) || this.deletedParts.has(key) || !this.statuses.has(key) || this.statuses.get(key)!.closing;
  }

  /** A row of the folder the import may link again to its activity: it does not stay as it is, and its column is mapped this time. */
  canRelink(entry: EstimateEntry): boolean { return !this.staysAsIs(entry) && this.mappedColumns.has(keyOfColumn(entry)); }

  /** The warning of an update that leaves values of the old file. */
  describeUpdateKept(replaceRows: boolean, removeRows: boolean): string {
    if (!this.isUpdate()) return '';
    let kept = 0;
    const missing: string[] = [];
    if (!replaceRows && this.rowsToReplace.length > 0) { kept += this.rowsToReplace.length; missing.push(this.say('EST_NAME_REPLACE')); }
    if (!removeRows && this.rowsToRemove.length > 0) { kept += this.rowsToRemove.length; missing.push(this.say('EST_NAME_REMOVE')); }
    return kept === 0 ? '' : this.say('EST_UPDATE_KEPT', { missing: missing.join(this.say('EST_AND')), file: this.content.fileName, count: kept, folder: this.targetFolder });
  }

  describeAddedAndRemoved(): string {
    const pairs = addedAndRemoved(this.rowsToAdd, this.rowsToRemove, this.say);
    return pairs.length === 0 ? '' : this.say('EST_ADDED_AND_REMOVED', { count: pairs.length, names: groupedNames(pairs) });
  }

  /** One line per row Replace or Remove would change. */
  describeChanges(): string[] {
    return [
      ...this.rowsToReplace.map((row, i) => this.say('EST_CHANGE_REPLACE', { text: describeReplacement(this.replacedRows[i]!, row, this.layout, this.say) })),
      ...this.rowsToRemove.map((row) => this.say('EST_CHANGE_REMOVE', { text: describeRemoval(row, this.layout, this.say) })),
    ];
  }

  describeUnmapped(): string { return this.unmappedColumns.join(', '); }

  /** "P123 (no level...), P456 (level COMPLETED)": the first ten, or every one. */
  describeRefusedParts(allParts = false): string {
    const named = [...this.refusedParts].map(([key, reason]) => `${this.refusedLabels.get(key)} (${reason})`);
    if (allParts || named.length <= 10) return named.join(', ');
    return `${named.slice(0, 10).join(', ')}, ${this.say('EST_AND_OTHERS', { count: named.length - 10 })}`;
  }

  describeLeftOut(allParts = false): string {
    const lines = [this.unmappedColumns.length > 0 ? this.say('EST_UNMAPPED_LEFT', { names: this.describeUnmapped() }) : this.say('EST_UNMAPPED_NONE')];
    if (this.refusedParts.size > 0) lines.push(this.say('EST_REFUSED_LEFT', { count: this.refusedParts.size, project: this.project, parts: this.describeRefusedParts(allParts) }));
    return lines.join('\n');
  }

  /** The final content of the folder, pile by pile, as the boxes say; the activity of every row written or removed joins `touched`. */
  composeFinalRows(addRows: boolean, replaceRows: boolean, removeRows: boolean, touched: Set<string>, result: EstimateResult): EstimateEntry[] {
    const finalRows = [...this.rowsUntouched, ...this.rowsUnchanged];
    result.rowsKept = finalRows.length;
    this.rowsToReplace.forEach((row, i) => {
      const before = this.replacedRows[i]!;
      if (!replaceRows) { finalRows.push(before); result.rowsKept += 1; return; }
      finalRows.push(row);
      touched.add(entryActivityKey(row));
      touched.add(entryActivityKey(before));
      result.rowsReplaced += 1;
      result.changes.push(this.say('EST_CHANGE_REPLACE', { text: describeReplacement(before, row, this.layout, this.say) }));
    });
    for (const row of this.rowsToAdd) {
      if (!addRows) { result.rowsNotAdded += 1; continue; }
      finalRows.push(row);
      touched.add(entryActivityKey(row));
      result.rowsAdded += 1;
    }
    for (const row of this.rowsToRemove) {
      if (!removeRows) { finalRows.push(row); result.rowsKept += 1; continue; }
      touched.add(entryActivityKey(row));
      result.rowsRemoved += 1;
      result.changes.push(this.say('EST_CHANGE_REMOVE', { text: describeRemoval(row, this.layout, this.say) }));
    }
    result.totalHours = 0;
    result.totalCost = 0;
    for (const row of finalRows) {
      if (entryIsWork(row, this.layout)) result.totalHours += row.hours ?? 0;
      const cost = entryCostCategory(row, this.layout);
      if (!countsInEstimate(cost, this.layout)) continue;
      result.totalCost += entryCost(row, this.layout);
      result.addCost(cost, entryCost(row, this.layout));
    }
    return finalRows;
  }

  // ───────────── The parts without an active level (R-IMP-37) ─────────────

  private findRefusedParts(levels: readonly WorldLevel[]): void {
    const deleted = new Map<string, WorldLevel>();
    for (const level of levels) {
      const key = normalizeCode(level.part);
      if (level.deleted) { if (!deleted.has(key)) deleted.set(key, level); continue; }
      // An active level wins when a part has two.
      if (!this.statuses.has(key) || !level.closing) this.statuses.set(key, { status: level.status.trim(), closing: level.closing });
    }
    for (const key of deleted.keys()) if (!this.statuses.has(key)) this.deletedParts.add(key);
    for (const row of this.content.partRows) {
      const key = normalizeCode(row.label);
      if (this.refusedParts.has(key) || !this.partProducesEntries(row)) continue;
      const status = this.statuses.get(key);
      let reason = '';
      if (!status && deleted.has(key)) reason = this.say('EST_PART_DELETED', { phrase: deleted.get(key)!.deletedPhrase });
      else if (!status) reason = this.say('EST_PART_NONE', { project: this.project });
      else if (status.closing) reason = this.say('EST_PART_CLOSED', { status: status.status.toUpperCase() });
      if (reason === '') continue;
      this.refusedParts.set(key, reason);
      this.refusedLabels.set(key, row.label);
    }
  }

  /** True when the part would produce a row: a checked hours column with hours on some work row, or an amount. */
  private partProducesEntries(row: EstimateContent['partRows'][number]): boolean {
    return this.content.columns.some((column) => {
      if (column.kind === 'hoursPerPart') return isRequired(row, column.index) && hasHours(this.content, column.index);
      return column.kind === 'amount' && amountOf(row, column.index) !== 0;
    });
  }

  private reportRefusedParts(): void {
    if (this.refusedParts.size === 0) return;
    const byReason = new Map<string, string[]>();
    for (const [key, reason] of this.refusedParts) byReason.set(reason, [...(byReason.get(reason) ?? []), this.refusedLabels.get(key)!]);
    for (const [reason, parts] of byReason) this.warnings.push(this.say('EST_PARTS_REFUSED', { reason, count: parts.length, parts: parts.join(', ') }));
    this.warnings.push(this.say('EST_PARTS_REFUSED_STAY'));
  }

  // ───────────── One row per part checked, activity and work with hours ─────────────

  private collectMappedColumns(): void {
    for (const column of this.content.emptyColumns) this.headerColumns.add(keyOfColumn(column));
    for (const column of this.content.columns) {
      this.headerColumns.add(keyOfColumn(column));
      if (this.mappedId(column) === '') this.unmappedColumns.push(labelOfColumn(column));
      else this.mappedColumns.add(keyOfColumn(column));
    }
    // A column emptied in the file, still mapped: its old rows may go.
    for (const column of this.content.emptyColumns) if (this.mappedId(column) !== '') this.mappedColumns.add(keyOfColumn(column));
  }

  private normalize(now: string): EstimateEntry[] {
    const { content, layout } = this;
    const generalRows = this.choices.projectLevelRows(content);
    const entries: EstimateEntry[] = [];
    const index = new Map<string, number>();
    const partsSeen = new Set<string>();
    const columnsSeen = new Set<number>();
    const base = { project: this.project, sourceFile: content.fileName, importedOn: now, folder: content.fileName, scope: this.scope };
    const add = (entry: EstimateEntry, quiet = false): boolean => this.addOrMerge(entries, index, entry, quiet);
    for (const column of content.columns) {
      const id = this.mappedId(column);
      if (id === '') continue;
      const typeName = this.catalog.names.get(id) ?? '';
      // The type of the rows without part of the column.
      const projectType = this.choices.projectTypeFor(keyOfColumn(column), typeName);
      const key = column.index;
      const rowsAdded: number[] = [];
      const head = { ...base, category: column.category, type: column.type };
      const work = (part: string, activity: string, row: WorkRow): EstimateEntry =>
        newEntry({ ...head, part, activity, workCategory: row.category, workType: row.type, hours: hoursOf(row, key), rate: row.rate, cost: layout.costs.hours });
      const amount = (part: string, activity: string, value: number): EstimateEntry =>
        newEntry({ ...head, part, activity, value, cost: columnCostCategory(column.category, layout) });
      if (column.kind === 'hoursPerPart') {
        for (const part of content.partRows) {
          if (!isRequired(part, key) || this.isPartRefused(part.label)) continue;
          for (const row of content.workRows) {
            if (hoursOf(row, key) === 0) continue;
            if (add(work(part.label, typeName, row))) this.workEntries += 1;
            partsSeen.add(normalizeCode(part.label));
            columnsSeen.add(key);
          }
        }
        // A general row put at the project level, as a part without number; quiet only when an EARLIER general row gave the entry.
        const generalKeys = new Set<string>();
        for (const general of generalRows) {
          const rowKeys = new Set<string>();
          if (isRequired(general, key)) {
            for (const row of content.workRows) {
              if (hoursOf(row, key) === 0) continue;
              const entry = work('', projectType, row);
              const own = entryKey(entry);
              if (add(entry, generalKeys.has(own) && !rowKeys.has(own))) this.generalEntries += 1;
              rowKeys.add(own);
              columnsSeen.add(key);
            }
          }
          for (const own of rowKeys) generalKeys.add(own);
          if (rowKeys.size > 0) rowsAdded.push(general.row);
        }
      } else if (column.kind === 'genericHours') {
        // A column whose hours add up to 0 gives no hours.
        if (columnHoursTotal(content, key) !== 0) {
          for (const row of content.workRows) {
            if (hoursOf(row, key) === 0) continue;
            if (add(work('', projectType, row))) this.genericEntries += 1;
            columnsSeen.add(key);
          }
        }
      } else if (column.kind === 'amount') {
        for (const part of content.partRows) {
          const value = amountOf(part, key);
          if (value === 0 || this.isPartRefused(part.label)) continue;
          if (add(amount(part.label, typeName, value))) this.amountEntries += 1;
          partsSeen.add(normalizeCode(part.label));
          columnsSeen.add(key);
        }
        for (const general of generalRows) {
          const value = amountOf(general, key);
          if (value === 0) continue;
          if (add(amount('', projectType, value), true)) this.generalEntries += 1;
          rowsAdded.push(general.row);
          columnsSeen.add(key);
        }
      }
      // The amounts of the tables under the work table, rows of the project, attached like the generic hours.
      if (column.kind !== 'attribute') {
        for (const row of content.amountRows) {
          const value = amountInTable(row, key);
          if (value === 0) continue;
          if (add(newEntry({ ...head, activity: projectType, workCategory: row.section, workType: row.label, value, cost: row.cost }))) this.projectAmountEntries += 1;
          columnsSeen.add(key);
        }
      }
      if (rowsAdded.length > 1) this.choices.mergedLines.push(this.say('EST_GENERAL_MERGED', { rows: rowsAdded.join(', '), column: columnLabel(column.category, column.type) }));
    }
    this.partsCovered = partsSeen.size;
    this.columnsUsed = columnsSeen.size;
    return entries;
  }

  /** Two rows of the same key cannot coexist: hours or amounts listed twice add up; any other duplicate is ignored. Both are told. */
  private addOrMerge(entries: EstimateEntry[], index: Map<string, number>, entry: EstimateEntry, quiet: boolean): boolean {
    const key = entryKey(entry);
    const position = index.get(key);
    if (position === undefined) {
      index.set(key, entries.push(entry) - 1);
      return true;
    }
    const existing = entries[position]!;
    if (entryIsWork(entry, this.layout) && entryIsWork(existing, this.layout)) entries[position] = { ...existing, hours: (existing.hours ?? 0) + (entry.hours ?? 0) };
    else if (entryIsAmount(entry, this.layout) && entryIsAmount(existing, this.layout)) entries[position] = { ...existing, value: (existing.value ?? 0) + (entry.value ?? 0) };
    else {
      this.warnings.push(this.say('EST_DUPLICATE_IGNORED', { row: describeEntry(entry, this.say) }));
      return false;
    }
    if (!quiet) this.warnings.push(this.say('EST_DUPLICATE_ADDED', { row: describeEntry(entry, this.say) }));
    return false;
  }

  // ───────────── The piles (R-IMP-38) ─────────────

  private activityRefused(entry: EstimateEntry): boolean {
    const key = entryActivityKey(entry);
    if (!this.refusedActivities.has(key)) return false;
    this.refusedHits.add(key);
    return true;
  }

  private classify(fileRows: readonly EstimateEntry[]): void {
    const keeps = new Set(this.content.keptKeys);
    const byKey = new Map<string, EstimateEntry>();
    const matched = new Set<string>();
    for (const row of this.folderRows) {
      // A second row of the same key is kept as it is.
      if (byKey.has(entryKey(row))) this.rowsUntouched.push(row);
      else byKey.set(entryKey(row), row);
    }
    for (const row of fileRows) {
      const key = entryKey(row);
      let refused = this.activityRefused(row) || keeps.has(key);
      const folderRow = byKey.get(key);
      if (!folderRow) { if (!refused) this.rowsToAdd.push(row); continue; }
      matched.add(key);
      if (!refused) refused = this.activityRefused(folderRow);
      if (refused) this.rowsUntouched.push(folderRow);
      else if (entriesDiffer(folderRow, row, this.layout)) {
        this.rowsToReplace.push({ ...row, id: folderRow.id });
        this.replacedRows.push(folderRow);
      } else {
        // A row of before the cost category takes the one of the file.
        this.rowsUnchanged.push(folderRow.cost.trim() === '' ? { ...folderRow, cost: row.cost } : folderRow);
      }
    }
    for (const [key, row] of byKey) {
      if (matched.has(key)) continue;
      if (this.activityRefused(row) || keeps.has(key) || !this.isReachable(row)) this.rowsUntouched.push(row);
      else this.rowsToRemove.push(row);
    }
  }

  /** A row of the folder the import may remove: its column is mapped this time (for an update: or gone from the header), and its part is neither refused, ignored, deleted nor closed. */
  private isReachable(entry: EstimateEntry): boolean {
    const key = keyOfColumn(entry);
    // An attribute row of an earlier import (its only copy) is never removed.
    if (columnCostCategory(entry.category, this.layout) === this.layout.costs.nothing) return false;
    if (!this.mappedColumns.has(key) && (!this.isUpdate() || this.headerColumns.has(key))) return false;
    if (entry.part.trim() === '') return true;
    const part = normalizeCode(entry.part);
    if (this.refusedParts.has(part) || this.choices.ignoredParts.has(part) || this.deletedParts.has(part)) return false;
    return !(this.statuses.get(part)?.closing ?? false);
  }

  private reportRefusedActivities(): void {
    if (this.refusedHits.size === 0) return;
    const names = [...this.refusedHits].map((key) => this.refusedActivities.get(key)).join(', ');
    this.warnings.push(this.say('EST_ACTIVITIES_REFUSED', { count: this.refusedHits.size, names }));
  }
}
