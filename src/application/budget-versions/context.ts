// What the gestures of the versions of the baseline read (Tracker
// Bud_Baseline, Bud_Context): the revisions the pack declares (planning
// options), the snapshot scenario of the budget and the field that ties an
// entry to its version, the versions of a project, the rows a version holds,
// and how a text is worded in the vocabulary of the workspace.
import type { SayVersion, VersionCode } from '../../domain/budget-versions/messages';
import { VERSION_MESSAGES } from '../../domain/budget-versions/messages';
import { MAX_VERSION } from '../../domain/budget-versions/draft';
import type { SnapshotRules } from '../../domain/budget-versions/snapshot';
import { scenarioValue } from '../../domain/budget/options';
import type { Rec } from '../../domain/model/records';
import type { Reader } from '../../domain/model/reading';
import type { RevisionOptions } from '../../domain/planning/options';
import type { Version, VersionState } from '../../domain/planning/revision';
import { parseNumber } from '../../domain/util/numbers';
import { formatCents, type Cents } from '../../domain/util/money';
import { fillTemplate, textOf } from '../../domain/util/text';
import { lineLabel } from '../../domain/work/model';
import { budgetContext, type BudgetContext, type BudgetServices } from '../budget/context';
import { projectCurrency } from '../budget/forecast';
import { entryOfRec, isDerivedRec, natureOf, type StoredEntry } from '../budget/ledger';
import { planningOptions } from '../planning/context';
import { ensureVersionTexts } from './texts';

export const VERSION_COMMAND = 'budget.versions';

export interface VersionContext {
  ctx: BudgetContext;
  revisions: RevisionOptions;
  rules: SnapshotRules;
  scenario: { snapshot: string; computed: string; actual: string };
  /** The field of an entry that names its version (it holds the id of the version). */
  versionField: string;
}

export interface VersionInfo extends Version {
  id: string;
  rec: Rec;
}

/** The context of the versions; undefined when the pack keeps none (no revisions, no snapshot scenario, no version on an entry). */
export function versionContext(services: BudgetServices, reader: Reader = services.store): VersionContext | undefined {
  const ctx = budgetContext(services, reader);
  const revisions = planningOptions(services).revisions;
  const versionField = ctx?.options.ledger.fields.version;
  if (!ctx || !revisions || !versionField || !reader.entityDef(revisions.entity)) return undefined;
  const snapshot = scenarioValue(ctx.lists, ctx.options.scenarios, 'snapshot');
  if (snapshot === undefined) return undefined;
  ensureVersionTexts(services);
  const { dimensions } = ctx.options.ledger;
  const adjustments = ctx.options.adjustments;
  const category = adjustments?.category ?? '';
  const list = dimensions.find((dimension) => dimension.key === category)?.list;
  const reserved = list && adjustments?.adjustmentRole ? ctx.lists.values(list).find((value) => value.roles.includes(adjustments.adjustmentRole!))?.value ?? '' : '';
  return {
    ctx, revisions, versionField,
    rules: {
      type: adjustments?.type ?? '', category, adjustment: reserved, line: dimensions.find((dimension) => dimension.kind === 'line')?.key ?? '',
      item: dimensions.find((dimension) => dimension.kind === 'item')?.key ?? '',
    },
    scenario: { snapshot, computed: scenarioValue(ctx.lists, ctx.options.scenarios, 'computed') ?? '', actual: scenarioValue(ctx.lists, ctx.options.scenarios, 'actual') ?? '' },
  };
}

/** R-PLN-34: the versions of a project, the lowest number first. */
export function versionsOf(v: VersionContext, projectId: string): VersionInfo[] {
  const { revisions, ctx } = v;
  const stateOf = (status: unknown): VersionState => (ctx.lists.hasRole(revisions.statusList, status, revisions.roles.draft) ? 'draft'
    : ctx.lists.hasRole(revisions.statusList, status, revisions.roles.current) ? 'current' : 'superseded');
  return ctx.reader.table(revisions.entity).find(revisions.fields.project, projectId)
    .map((rec) => ({ id: rec.id, rec, number: parseNumber(rec[revisions.fields.version]) ?? 0, state: stateOf(rec[revisions.fields.status]) }))
    .sort((a, b) => a.number - b.number);
}

export const statusWith = (v: VersionContext, role: string): string => v.ctx.lists.withRole(v.revisions.statusList, role)[0]?.value ?? '';

/** The rows a version holds: the entries of the snapshot scenario that name it (those of deleted items and lines included). */
export function versionRows(v: VersionContext, projectId: string, versionId: string): StoredEntry[] {
  const { entity, fields } = v.ctx.options.ledger;
  const rows: StoredEntry[] = [];
  for (const rec of v.ctx.reader.table(entity).find(fields.project, projectId)) {
    if (textOf(rec[v.versionField]) !== versionId || natureOf(v.ctx, rec[fields.scenario]) !== 'snapshot') continue;
    rows.push(entryOfRec(v.ctx, rec));
  }
  return rows;
}

/** C-PLN-27: a row of a draft typed by hand (not taken from the computed scenario). */
export const isTypedRow = (v: VersionContext, row: StoredEntry): boolean => !isDerivedRec(v.ctx, row.rec);

const scenarioLabel = (v: VersionContext, value: string): string => v.ctx.lists.label(v.ctx.options.scenarios.list, value) || value;

/** Says a text of the versions in the language of the workspace; a pack words it its own way with a label `versions.<code>`. */
export function sayer(services: BudgetServices, v: VersionContext): SayVersion {
  const words = { computed: scenarioLabel(v, v.scenario.computed), snapshot: scenarioLabel(v, v.scenario.snapshot), actual: scenarioLabel(v, v.scenario.actual), max: MAX_VERSION };
  return (code: VersionCode, params = {}) => (services.i18n.has(`versions.${code}`) ? services.i18n.t(`versions.${code}`, { ...words, ...params }) : fillTemplate(VERSION_MESSAGES[code], { ...words, ...params }));
}

/** An amount as the texts of the versions write it: "1,300.00 USD". */
export function moneyOf(v: VersionContext, projectId: string): (cents: Cents) => string {
  const code = projectCurrency(v.ctx, projectId);
  return (cents) => `${formatCents(cents, { group: ',' })}${code ? ` ${code}` : ''}`;
}

/** How a project is named in a report: as the lines of the hierarchy name it. */
export function projectName(v: VersionContext, projectId: string): string {
  const root = v.ctx.work?.levels[0];
  return (root && v.ctx.work && v.ctx.reader.table(root.entity).get(projectId) ? lineLabel(v.ctx.work, { level: root, id: projectId }) : '') || projectId;
}
