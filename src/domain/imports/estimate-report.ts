// The report of one import of an estimate: the boxes checked, the rows
// added, replaced, removed and kept, what the file produced, the activities
// created and linked, the totals of the folder checked against those of the
// file, each row replaced or removed, the warnings. Port of the Tracker's
// Imp_EceResult (R-IMP-47, F-IMP-12, C-IMP-21).
import { bulletList } from './diff';
import { totalsDiffer, type EstimateLayout } from './estimate';
import { amountText, hoursText } from './estimate-content';
import type { Say } from './report';

export class EstimateResult {
  sourceFile = '';
  sheetName = '';
  comparedWith = '';
  project = '';
  optionsChecked = '';
  rowsAdded = 0;
  rowsReplaced = 0;
  rowsRemoved = 0;
  rowsKept = 0;
  rowsNotAdded = 0;
  workEntries = 0;
  genericEntries = 0;
  amountEntries = 0;
  projectAmountEntries = 0;
  generalEntries = 0;
  /** One line per general row and per part mapped by hand. */
  generalLines: string[] = [];
  /** The section on the attribute values, [] when none. */
  informationLines: string[] = [];
  partsCovered = 0;
  partsRefused = 0;
  columnsUsed = 0;
  unmappedCount = 0;
  unmappedNames = '';
  activitiesCreated = 0;
  activitiesLinked = 0;
  totalHours = 0;
  totalCost = 0;
  estimatesWritten = 0;
  estimatesCleared = 0;
  clearedNames = '';
  overrideText = '';
  costsFollowed = 0;
  /** False when the workspace keeps the import in its history (the Tracker cannot undo it). */
  undoable = true;
  readonly changes: string[] = [];
  readonly warnings: string[] = [];
  private readonly costs = new Map<string, number>();

  constructor(private readonly say: Say, private readonly layout: EstimateLayout) {}

  addCost(category: string, cost: number): void { this.costs.set(category.toLowerCase(), (this.costs.get(category.toLowerCase()) ?? 0) + cost); }
  costOf(category: string): number { return this.costs.get(category.toLowerCase()) ?? 0; }
  addWarning(message: string): void { if (message.trim() !== '') this.warnings.push(message.trim()); }

  /**
   * R-IMP-47: one warning per total of the file that differs from the cost of the folder by more than the
   * tolerance; a total named by no cost category adds up the categories `sums` gives it (the engineering total).
   */
  checkTotals(fileTotals: Readonly<Record<string, { label: string; amount: number }>>, sums: Readonly<Record<string, readonly string[]>>): void {
    for (const kind of [...new Set([this.layout.costs.hours, ...this.layout.costs.amounts, ...Object.keys(sums)])]) {
      const total = fileTotals[kind];
      if (!total) continue;
      const imported = sums[kind] ? sums[kind]!.reduce((sum, cost) => sum + this.costOf(cost), 0) : this.costOf(kind);
      if (!totalsDiffer(total.amount, imported, this.layout)) continue;
      this.addWarning(this.say('EST_TOTAL_GAP', { kind, imported: amountText(imported), label: total.label.trim(), total: amountText(total.amount), gap: amountText(imported - total.amount) }));
    }
  }

  title(): string { return this.say(this.warnings.length > 0 ? 'EST_TITLE_WARNINGS' : 'EST_TITLE_OK'); }

  /** "Labour 1,000.00 ; Direct services 0.00 ; Material 0.00 ; Tooling 0.00 (not in the totals of the file)". */
  private costLine(outside: readonly string[]): string {
    return [this.layout.costs.hours, ...this.layout.costs.amounts]
      .map((cost) => `${cost} ${amountText(this.costOf(cost))}${outside.includes(cost) ? ` ${this.say('EST_NOT_IN_TOTALS')}` : ''}`).join(' ; ');
  }

  /** The whole report; `outside` names the cost categories the totals of the file leave out. */
  buildSummary(outside: readonly string[] = []): string {
    const { say } = this;
    const produced = this.workEntries + this.genericEntries + this.amountEntries + this.projectAmountEntries + this.generalEntries;
    const lines = [
      say('EST_SUM_FILE', { file: this.sourceFile }), say('EST_SUM_SHEET', { sheet: this.sheetName }), say('EST_SUM_PROJECT', { project: this.project }),
      say('EST_SUM_COMPARED', { mode: this.comparedWith }), say('EST_SUM_BOXES', { boxes: this.optionsChecked }), '',
      say('EST_SUM_ADDED', { count: this.rowsAdded }), say('EST_SUM_REPLACED', { count: this.rowsReplaced }), say('EST_SUM_REMOVED', { count: this.rowsRemoved }),
      say('EST_SUM_KEPT', { count: this.rowsKept }),
    ];
    if (this.rowsNotAdded > 0) lines.push(say('EST_SUM_NOT_ADDED', { count: this.rowsNotAdded }));
    lines.push(
      '', say('EST_SUM_PRODUCED', { count: produced }), say('EST_SUM_WORK', { count: this.workEntries }), say('EST_SUM_GENERIC', { count: this.genericEntries }),
      say('EST_SUM_AMOUNTS', { count: this.amountEntries }), say('EST_SUM_PROJECT_AMOUNTS', { count: this.projectAmountEntries }),
      say('EST_SUM_GENERAL', { count: this.generalEntries }), say('EST_SUM_PARTS', { count: this.partsCovered }), say('EST_SUM_PARTS_REFUSED', { count: this.partsRefused }),
      say('EST_SUM_COLUMNS', { count: this.columnsUsed }),
      `${say('EST_SUM_UNMAPPED', { count: this.unmappedCount })}${this.unmappedCount > 0 ? ` -- ${this.unmappedNames}` : ''}`,
    );
    if (this.generalLines.length > 0) lines.push(say('EST_SUM_GENERAL_HEAD'), ...this.generalLines);
    lines.push(...this.informationLines);
    lines.push(say('EST_SUM_CREATED', { count: this.activitiesCreated }));
    if (this.activitiesCreated > 0) lines.push(`  ${say('EST_SUM_CREATED_NOTE')}`);
    lines.push(
      say('EST_SUM_LINKED', { count: this.activitiesLinked }), say('EST_SUM_HOURS', { hours: hoursText(this.totalHours) }), say('EST_SUM_COST', { cost: amountText(this.totalCost) }),
      say('EST_SUM_BY_CATEGORY', { costs: this.costLine(outside) }), say('EST_SUM_ESTIMATES', { count: this.estimatesWritten }),
    );
    if (this.estimatesCleared > 0) lines.push(say('EST_SUM_CLEARED', { count: this.estimatesCleared, names: this.clearedNames }));
    if (this.costsFollowed > 0) lines.push(say('EST_SUM_FOLLOWED', { count: this.costsFollowed }));
    if (this.overrideText !== '') lines.push(this.overrideText);
    lines.push(say(this.undoable ? 'EST_SUM_UNDOABLE' : 'EST_SUM_NOT_UNDOABLE'));
    if (this.changes.length > 0) lines.push('', say('EST_SUM_CHANGES', { count: this.changes.length }), bulletList(this.changes));
    if (this.warnings.length > 0) lines.push('', say('EST_SUM_WARNINGS', { count: this.warnings.length }), bulletList(this.warnings));
    return `${lines.join('\n')}\n`;
  }
}
