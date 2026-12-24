// Reading the versions of a baseline (Tracker Bud_Baseline.CompareVersions,
// Dom_Baseline.Compare; F-PLN-21, F-PLN-22, F-BUD-34, R-PLN-40, R-BUD-84,
// C-BUD-08, C-BUD-34): the list of the versions with what each holds, a
// version consulted read-only (its lines by month), and two versions
// compared item by item — the latest pair by default, any two on request.
import { accumulate, changeOf, compareItemLabel, compareSummary, compareTotals, notDatedNote, type Change, type CompareLine, type Totals } from '../../domain/budget-versions/compare';
import { levelLines, versionChoice } from '../../domain/budget-versions/draft';
import { monthLabel } from '../../domain/budget/periods';
import { msg } from '../../domain/planning/messages';
import { latestPair, nothingToCompare, type VersionState } from '../../domain/planning/revision';
import type { MonthKey } from '../../domain/util/dates';
import type { Cents } from '../../domain/util/money';
import { clean, textOf } from '../../domain/util/text';
import type { BudgetServices } from '../budget/context';
import { projectCurrency, projectForecast } from '../budget/forecast';
import { treePath, treeWord } from '../budget/grid';
import { dimensionLabel, type StoredEntry } from '../budget/ledger';
import { sayer as planSayer } from '../planning/context';
import { isTypedRow, projectName, sayer, versionContext, versionRows, versionsOf, type VersionContext, type VersionInfo } from './context';

export interface VersionLine {
  id: string;
  number: number;
  state: VersionState;
  stateLabel: string;
  lines: number;
  typed: number;
  total: Cents;
  appliedOn: string;
  approvedBy: string;
  reference: string;
  comments: string;
}

/** F-PLN-21: the versions of a project, the latest first, with what each holds. */
export function versionList(services: BudgetServices, projectId: string): VersionLine[] {
  const v = versionContext(services);
  if (!v) return [];
  const f = v.revisions.fields;
  const text = (version: VersionInfo, field: string | undefined): string => (field ? clean(textOf(version.rec[field])) : '');
  // The state reads as the pack names it (the label of its status); the engine's own word when the pack names none.
  const stateLabel = (version: VersionInfo): string => v.ctx.lists.label(v.revisions.statusList, version.rec[f.status]) || services.i18n.t(`versions.state.${version.state}`);
  return versionsOf(v, projectId).map((version) => {
    const rows = versionRows(v, projectId, version.id);
    return {
      id: version.id, number: version.number, state: version.state, stateLabel: stateLabel(version), lines: rows.length, typed: rows.filter((row) => isTypedRow(v, row)).length,
      total: rows.reduce((sum, row) => sum + row.amount, 0), appliedOn: text(version, f.appliedOn), approvedBy: text(version, f.approvedBy), reference: text(version, f.reference), comments: text(version, f.comments),
    };
  }).reverse();
}

/**
 * R-PLN-40, R-BUD-84 (V-236, Bud_Baseline.ItemText): the label of an item of a
 * version, in the order of the tree: "P/N 123 / MANAGED / TOOLING / 123 -
 * Design"; the line of the adjustments reads "ADJUSTMENT / MANAGED".
 */
function rowLabel(services: BudgetServices, v: VersionContext, row: Pick<StoredEntry, 'dims'>): string {
  const { dimensions } = v.ctx.options.ledger;
  const { i18n } = services;
  const levels = v.ctx.options.tree?.levels ?? dimensions.map((dimension) => dimension.key);
  const category = v.rules.category === '' ? '' : clean(row.dims[v.rules.category]);
  if (v.rules.adjustment !== '' && category.toUpperCase() === v.rules.adjustment.toUpperCase()) return compareItemLabel(category.toUpperCase(), v.rules.type === '' ? '' : clean(row.dims[v.rules.type]));
  const path = treePath(v.ctx, row);
  let lineText = '';
  return compareItemLabel(...levels.map((key, index) => {
    const dimension = dimensions.find((candidate) => candidate.key === key);
    const value = path[index] ?? '';
    if (!dimension) return value;
    if (dimension.kind === 'line') {
      if (value === '') return treeWord(services, v.ctx, 'none', key);
      lineText = dimensionLabel(v.ctx, dimension, value);
      const last = lineText.split(' / ').pop() ?? lineText;
      return i18n.has(`budget.tree.${key}`) ? i18n.t(`budget.tree.${key}`, { label: last }) : lineText;
    }
    const label = dimensionLabel(v.ctx, dimension, value);
    // An item reads by its line's own name and what tells it apart there ("123 - Design").
    return dimension.kind === 'item' && lineText !== '' && label.startsWith(lineText) ? `${lineText.split(' / ').pop() ?? ''}${label.slice(lineText.length)}` : label;
  }));
}

/** What two rows of two versions share: the item, else the line (its dimensions). */
function rowKey(v: VersionContext, row: StoredEntry): string {
  const item = v.rules.item === '' ? '' : clean(row.dims[v.rules.item]);
  return item !== '' ? `A|${item}` : `L|${v.ctx.options.ledger.dimensions.map((dimension) => clean(row.dims[dimension.key]).toUpperCase()).join('|')}`;
}

export interface VersionView {
  title: string;
  number: number;
  state: VersionState;
  currency: string;
  months: { month: MonthKey; label: string }[];
  /** A draft that takes amounts now: its lines are typed month by month (R-BUD-82). */
  editable: boolean;
  rows: { key: string; label: string; typed: boolean; /** The line a typed amount goes to; undefined for the line of the adjustments. */ dims?: Record<string, string>; cells: (Cents | null)[]; notDated: Cents | null; total: Cents }[];
  totals: { cells: Cents[]; notDated: Cents; total: Cents };
}

/** C-BUD-34: the version asked for by its number, as typed ('' or 0: the active one). */
export function versionByNumber(services: BudgetServices, projectId: string, typed: unknown): { ok: true; version: VersionInfo | undefined } | { ok: false; message: string } {
  const v = versionContext(services);
  if (!v) return { ok: false, message: planSayer(services)(msg('BL_NO_TABLES')) };
  const say = sayer(services, v);
  const choice = versionChoice(typed);
  if ('problem' in choice) return { ok: false, message: say(choice.problem) };
  const versions = versionsOf(v, projectId);
  if (choice.version === 0) return { ok: true, version: versions.find((version) => version.state === 'draft') ?? versions.find((version) => version.state === 'current') };
  const found = versions.find((version) => version.number === choice.version);
  return found ? { ok: true, version: found } : { ok: false, message: say('VER_VERSION_MISSING', { version: choice.version }) };
}

/** F-PLN-21, C-BUD-08: a version consulted read-only: its lines by month, what is not dated, its totals. */
export function versionView(services: BudgetServices, projectId: string, versionId: string, moreMonths: readonly MonthKey[] = []): VersionView | undefined {
  const v = versionContext(services);
  const version = v ? versionsOf(v, projectId).find((candidate) => candidate.id === versionId) : undefined;
  if (!v || !version) return undefined;
  const entries = versionRows(v, projectId, versionId);
  const editable = version.state === 'draft' && !services.store.readOnly().on;
  // A draft shows every item of the computed scenario as a line to type on, and its months (the structure lines of the original).
  const forecast = editable ? projectForecast(services, projectId) : undefined;
  const months = [...new Set([...entries.map((row) => row.month), ...(forecast?.entries ?? []).map((entry) => entry.month), ...moreMonths].filter((month): month is MonthKey => month !== null))].sort();
  const byKey = new Map<string, VersionView['rows'][number]>();
  const reserved = (dims: Record<string, string>): boolean => v.rules.category !== '' && v.rules.adjustment !== '' && clean(dims[v.rules.category]).toUpperCase() === v.rules.adjustment.toUpperCase();
  const lineOf = (row: Pick<StoredEntry, 'dims'>): VersionView['rows'][number] => {
    const key = rowKey(v, row as StoredEntry);
    let line = byKey.get(key);
    if (!line) byKey.set(key, (line = { key, label: rowLabel(services, v, row), typed: false, dims: reserved(row.dims) ? undefined : row.dims, cells: months.map(() => null), notDated: null, total: 0 }));
    return line;
  };
  for (const item of forecast?.items ?? []) lineOf({ dims: item.dims });
  if (editable) {
    // R-PLN-38 (LevelLines): the levels above the items the entries already use take amounts too (a category of a line, a type of the project).
    const { dimensions } = v.ctx.options.ledger;
    const levels = v.ctx.options.tree?.levels ?? dimensions.map((dimension) => dimension.key);
    const kindOf = (key: string): string => dimensions.find((dimension) => dimension.key === key)?.kind ?? '';
    const lineKey = levels.find((key) => kindOf(key) === 'line') ?? '';
    const valueKeys = levels.filter((key) => kindOf(key) === 'value');
    const known = (key: string, value: string): boolean => { const list = dimensions.find((dimension) => dimension.key === key)?.list; return !list || v.ctx.lists.values(list).some((candidate) => candidate.value.toUpperCase() === value.toUpperCase()); };
    const used = [...(forecast?.entries ?? []), ...entries].filter((entry) => !reserved(entry.dims)).map((entry) => {
      const path = treePath(v.ctx, entry);
      return { line: lineKey === '' ? '' : path[levels.indexOf(lineKey)] ?? '', values: valueKeys.map((key) => clean(entry.dims[key])) };
    }).filter((entry) => entry.values.every((value, index) => value === '' || known(valueKeys[index]!, value)));
    for (const level of levelLines(used)) {
      const dims: Record<string, string> = Object.fromEntries(dimensions.map((dimension) => [dimension.key, '']));
      if (lineKey !== '') dims[lineKey] = level.line;
      valueKeys.forEach((key, index) => { dims[key] = level.values[index] ?? ''; });
      lineOf({ dims });
    }
  }
  for (const row of entries) {
    const line = lineOf(row);
    if (isTypedRow(v, row)) line.typed = true;
    if (row.month === null) line.notDated = (line.notDated ?? 0) + row.amount;
    else { const index = months.indexOf(row.month); line.cells[index] = (line.cells[index] ?? 0) + row.amount; }
    line.total += row.amount;
  }
  const rows = [...byKey.values()].sort((a, b) => a.label.localeCompare(b.label));
  return {
    title: services.i18n.t('versions.view.title', { version: version.number, state: services.i18n.t(`versions.state.${version.state}`) }), number: version.number, state: version.state,
    currency: projectCurrency(v.ctx, projectId), months: months.map((month) => ({ month, label: monthLabel(month) })), rows, editable,
    totals: { cells: months.map((_, index) => rows.reduce((sum, row) => sum + (row.cells[index] ?? 0), 0)), notDated: rows.reduce((sum, row) => sum + (row.notDated ?? 0), 0), total: rows.reduce((sum, row) => sum + row.total, 0) },
  };
}

export interface Comparison {
  previous: number;
  current: number;
  lines: (CompareLine & { change: Change; changeLabel: string })[];
  variance: Cents;
  /** The report as the Tracker words it (cut to its length, the not dated named). */
  summary: string;
  currency: string;
}

function totalsOf(services: BudgetServices, v: VersionContext, rows: readonly StoredEntry[], labels: Map<string, string>): { totals: Totals; notDated: Cents } {
  const totals: Totals = new Map();
  let notDated = 0;
  for (const row of rows) {
    const key = rowKey(v, row);
    accumulate(totals, key, row.amount);
    if (!labels.has(key)) labels.set(key, rowLabel(services, v, row));
    if (row.month === null) notDated += row.amount;
  }
  return { totals, notDated };
}

/** F-PLN-22, F-BUD-34, R-PLN-40, R-BUD-84: two versions compared item by item; without numbers, the two latest. */
export function compareVersions(services: BudgetServices, projectId: string, pair?: { previous: number; current: number }): { ok: true; value: Comparison } | { ok: false; message: string } {
  const v = versionContext(services);
  if (!v) return { ok: false, message: planSayer(services)(msg('BL_NO_TABLES')) };
  const versions = versionsOf(v, projectId);
  const say = sayer(services, v);
  const chosen = pair ?? latestPair(versions);
  if (!chosen) return { ok: false, message: planSayer(services)(nothingToCompare(versions[0]?.number ?? 0)) };
  const find = (number: number): VersionInfo | undefined => versions.find((version) => version.number === number);
  const before = find(chosen.previous);
  const after = find(chosen.current);
  if (!before || !after) return { ok: false, message: say('VER_VERSION_MISSING', { version: before ? chosen.current : chosen.previous }) };
  if (before.id === after.id) return { ok: false, message: services.i18n.t('versions.compare.same') };
  const labels = new Map<string, string>();
  const previous = totalsOf(services, v, versionRows(v, projectId, before.id), labels);
  const current = totalsOf(services, v, versionRows(v, projectId, after.id), labels);
  const lines = compareTotals(previous.totals, current.totals, labels);
  const note = notDatedNote(say, before.number, after.number, previous.notDated, current.notDated);
  const body = compareSummary(say, projectName(v, projectId), before.number, after.number, lines);
  return {
    ok: true,
    value: {
      previous: before.number, current: after.number, currency: projectCurrency(v.ctx, projectId),
      lines: lines.map((line) => ({ ...line, change: changeOf(line), changeLabel: say(changeOf(line)) })),
      variance: lines.reduce((sum, line) => sum + (line.current - line.previous), 0), summary: note === '' ? body : `${body}\n\n${note}`,
    },
  };
}
