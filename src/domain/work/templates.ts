// Templates that give a project its items (port of Dom_Phases): a list of
// types of the catalogue, each with its checklist, its lead time, its
// predecessors and, optionally, the values of a "subset" field of the lines it
// is reserved to (the Substantiation Types of the Tracker). Applying a
// template creates only what is MISSING; nothing that exists is touched.
import type { Refusal } from '../model/records';
import { listKey } from '../util/text';
import { parseLeadTime } from './dates';
import { normalizePredecessors, splitCodes } from './deps/graph';
import { workRefusal } from './messages';
import type { TemplateSay } from './template-texts';

/** R-SCH-65: the values an element is reserved to: separated by ; or , — none means every line. */
export function subsetValues(value: unknown): string[] {
  const parts = Array.isArray(value) ? value.map(String) : String(value ?? '').split(/[;,]/);
  const out: string[] = [];
  for (const part of parts) {
    const text = part.trim();
    if (text !== '' && !out.some((known) => listKey(known) === listKey(text))) out.push(text);
  }
  return out;
}

/** R-SCH-66: two lists overlap when they share a value; an empty list overlaps everything. */
export function subsetsOverlap(a: unknown, b: unknown): boolean {
  const left = subsetValues(a);
  const right = subsetValues(b);
  return left.length === 0 || right.length === 0 || left.some((x) => right.some((y) => listKey(x) === listKey(y)));
}

/** R-SCH-70: an element reaches a line when it is for all, or reserved to the value the line holds. */
export function appliesTo(subset: unknown, lineValue: unknown): boolean {
  const values = subsetValues(subset);
  if (values.length === 0) return true;
  const wanted = listKey(lineValue);
  return wanted !== '' && values.some((value) => listKey(value) === wanted);
}

/** R-SCH-65: the values checked against the list and written its way; refused on a root-level type. */
export function subsetProblem(typed: unknown, allowed: readonly string[], rootLevel: boolean, field: string): { stored: string[]; problem?: Refusal } {
  const values = subsetValues(typed);
  if (values.length === 0) return { stored: [] };
  if (rootLevel) return { stored: [], problem: workRefusal('WORK_TEMPLATE_SUBSET_ROOT', { field }) };
  const stored: string[] = [];
  const unknown: string[] = [];
  for (const value of values) {
    const match = allowed.find((candidate) => listKey(candidate) === listKey(value));
    if (match) stored.push(match); else unknown.push(`'${value}'`);
  }
  if (unknown.length === 0) return { stored };
  return { stored: [], problem: workRefusal('WORK_TEMPLATE_SUBSET_UNKNOWN', { field, unknown: unknown.join(', '), values: allowed.length > 0 ? allowed.join(', ') : 'none', ...(allowed.length > 0 ? {} : { variant: 'EMPTY' }) }) };
}

/** R-SCH-64: the name of a template: required, unique whatever the case, never shaped like an identifier. */
export function templateNameProblem(candidate: string, others: readonly string[], idPrefix = ''): Refusal | null {
  const name = candidate.trim();
  if (name === '') return workRefusal('WORK_TEMPLATE_NAME');
  if (idPrefix !== '' && name.toUpperCase().startsWith(idPrefix.toUpperCase()) && /^\d+$/.test(name.slice(idPrefix.length))) {
    return workRefusal('WORK_TEMPLATE_NAME_ID', { name, prefix: idPrefix });
  }
  const taken = others.find((other) => other.trim().toLowerCase() === name.toLowerCase());
  return taken === undefined ? null : workRefusal('WORK_TEMPLATE_NAME_TAKEN', { name: taken.trim() });
}

/** R-SCH-64: a template that projects follow is not deleted. */
export function templateDeleteProblem(name: string, followers: number, deletedFollowers = 0): Refusal | null {
  if (followers > 0) return workRefusal('WORK_TEMPLATE_FOLLOWED', { name, count: followers });
  return deletedFollowers > 0 ? workRefusal('WORK_TEMPLATE_FOLLOWED_DELETED', { name, count: deletedFollowers }) : null;
}

/** R-SCH-73: the template a project follows after its form: the stored value stays when nothing is chosen or when the choice names it already. */
export function followedTemplate(stored: string, chosen: string, isChosen: boolean): string {
  return !isChosen || chosen.trim().toLowerCase() === stored.trim().toLowerCase() ? stored : chosen.trim();
}

/** R-SCH-73: "create the missing items now" needs a template that exists. */
export function applyChoiceProblem(applyNow: boolean, templateId: string, known: boolean): Refusal | null {
  if (!applyNow) return null;
  if (templateId.trim() === '') return workRefusal('WORK_TEMPLATE_CHOICE');
  return known ? null : workRefusal('WORK_TEMPLATE_UNKNOWN', { template: templateId.trim() });
}

export interface TemplateItem {
  id?: string;
  /** Code of the type. */
  type: string;
  titles?: unknown;
  leadTime?: unknown;
  predecessors?: unknown;
  subset?: unknown;
}

/** R-SCH-66: a type comes at most once per set of overlapping values. `others`: the other elements of the template. */
export function addTypeProblem(others: readonly TemplateItem[], type: string, subset: unknown): Refusal | null {
  const code = type.trim().toUpperCase();
  if (code === '') return workRefusal('WORK_TEMPLATE_TYPE_REQUIRED');
  const twin = others.find((item) => item.type.trim().toUpperCase() === code && subsetsOverlap(item.subset, subset));
  if (!twin) return null;
  const held = subsetValues(twin.subset);
  return workRefusal('WORK_TEMPLATE_TYPE_TWICE', { type: code, scope: held.length > 0 ? held.join('; ') : 'every value', all: held.length === 0, ...(held.length > 0 ? {} : { variant: 'ALL' }) });
}

/** R-SCH-66: a type stays open to another element while none of its elements is "for all". */
export const typeOpenToAdd = (items: readonly TemplateItem[], type: string): boolean =>
  !items.some((item) => item.type.trim().toUpperCase() === type.trim().toUpperCase() && subsetValues(item.subset).length === 0);

/** R-SCH-67: the lead time of an element is stored empty while it equals that of its type. */
export function storedLeadTime(typed: unknown, typeDefault: unknown): number | null {
  const days = parseLeadTime(typed);
  if (days === null) return null;
  return parseLeadTime(typeDefault) === days ? null : days;
}

/** R-SCH-67, R-SCH-71: the predecessors an element (or the item created from it) keeps: its own when given AND different from its type's. */
export function ownPredecessors(templatePredecessors: unknown, typePredecessors: unknown): string[] {
  const own = normalizePredecessors(templatePredecessors);
  return own === '' || own === normalizePredecessors(typePredecessors) ? [] : splitCodes(own);
}

/** R-SCH-71: the lead time of the item created: that of the template when it reads, else the default of the type. */
export function leadTimeOf(templateLead: unknown, typeLead: unknown): number | null {
  return parseLeadTime(templateLead) ?? parseLeadTime(typeLead);
}

export interface TypeInfo { name: string; root: boolean; active: boolean }
export interface TargetLine { key: string; subsetValue?: unknown }
/** A type of the template left out: unknown to the catalogue, or (its name given) inactive in it. */
export interface SkippedType { type: string; name?: string }
export interface PlanEntry { line: string; type: string; item: TemplateItem; exists: boolean }

/** The key of a planned item: its line (empty for the project) and its type. */
export const planKey = (line: string, type: string): string => `${line}#${type.trim().toUpperCase()}`;

/**
 * R-SCH-70: what applying a template would create. A root-level type gives one item on the project
 * (left out when the application is for new lines only), another gives one item on each line whose
 * subset value the element admits. Nothing is planned twice; what exists is marked, never touched.
 */
export function planApplication(
  items: readonly TemplateItem[], types: ReadonlyMap<string, TypeInfo>, lines: readonly TargetLine[], withProject: boolean, existing: ReadonlySet<string>,
): { plan: PlanEntry[]; skipped: SkippedType[] } {
  const plan: PlanEntry[] = [];
  const skipped: SkippedType[] = [];
  const planned = new Set<string>();
  const note = (type: string, name?: string): void => { if (!skipped.some((known) => known.type === type)) skipped.push({ type, ...(name === undefined ? {} : { name }) }); };
  const add = (line: string, type: string, item: TemplateItem): void => {
    const key = planKey(line, type);
    if (planned.has(key)) return;
    planned.add(key);
    plan.push({ line, type, item, exists: existing.has(key) });
  };
  for (const item of items) {
    const code = item.type.trim().toUpperCase();
    if (code === '') continue;
    const definition = types.get(code);
    if (!definition) { note(code); continue; }
    if (definition.root && !withProject) continue;
    if (!definition.active) { note(code, definition.name); continue; }
    if (definition.root) add('', code, item);
    else for (const line of lines) if (appliesTo(item.subset, line.subsetValue)) add(line.key, code, item);
  }
  return { plan, skipped };
}

const activeLower = (item: TemplateItem, types: ReadonlyMap<string, TypeInfo>): boolean => {
  const definition = types.get(item.type.trim().toUpperCase());
  return definition !== undefined && definition.active && !definition.root;
};

/** R-SCH-72: the active types of the lower level the template gives to every line, or (`reserved`) reserves to values; each once. */
export function countLowerTypes(items: readonly TemplateItem[], types: ReadonlyMap<string, TypeInfo>, reserved = false): number {
  return new Set(items.filter((item) => activeLower(item, types) && (subsetValues(item.subset).length > 0) === reserved).map((item) => item.type.trim().toUpperCase())).size;
}

export function reservedValues(items: readonly TemplateItem[], types: ReadonlyMap<string, TypeInfo>): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (!activeLower(item, types)) continue;
    for (const value of subsetValues(item.subset)) if (!out.some((known) => listKey(known) === listKey(value))) out.push(value);
  }
  return out;
}

export interface ApplicationReport {
  template: string;
  target: string;
  created: number;
  subItems: number;
  /** Items of the lower level that will come with each new line (a project without line). */
  waiting: number;
  createdLines: string[];
  notes: string[];
  /** What a line of the lower level is called. */
  lineNoun: string;
}

/** C-SCH-44: the created lines a report names before "... and N more." (Sch_PhaseApply.MAX_LINES_SHOWN). */
export const MAX_REPORT_LINES = 60;
/** R-SCH-72: the report of an application (Dom_Phases.ApplicationReport), in the words of the pack. */
export function reportText(report: ApplicationReport, say: TemplateSay): string {
  const lines = [say('work.template.applied', { template: report.template, target: report.target }), ''];
  lines.push(report.created === 0 ? say('work.template.nothing') : say('work.template.created', { count: report.created, subItems: report.subItems }));
  if (report.waiting > 0) lines.push(say('work.template.waiting', { count: report.waiting, line: report.lineNoun }));
  lines.push(say('work.template.left'));
  const shown = report.createdLines.slice(0, MAX_REPORT_LINES);
  if (report.createdLines.length > shown.length) shown.push(say('work.template.more', { count: report.createdLines.length - shown.length }));
  if (shown.length > 0) lines.push('', say('work.template.createdHeading'), ...shown.map((line) => `- ${line}`));
  if (report.notes.length > 0) lines.push('', say('work.template.skippedHeading'), ...report.notes.map((line) => `- ${line}`));
  return `${lines.join('\n')}\n`;
}
