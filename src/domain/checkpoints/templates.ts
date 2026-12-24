// The templates of derived checkpoints, edited as a working copy (port of the
// rules of Ref_Gates and Dom_Rules): nothing is written before the whole copy
// is valid, and every reason it is not is listed at once (R-CFG-28, R-CFG-29).
import { clean } from '../util/text';
import { splitCodes } from './derived';

export interface TemplateDraft { id: string; name: string }
export interface GateDraft { id: string; template: string; name: string; level: string; closing: string; required: string[]; sort: number }
export interface TemplateCopy { templates: TemplateDraft[]; gates: GateDraft[] }
/** A sentence to say: a key of the texts and its parameters. */
export interface Line { key: string; params?: Record<string, unknown> }

const same = (a: unknown, b: unknown): boolean => clean(a).toLowerCase() === clean(b).toLowerCase();

/** C-CFG-17: "TPL-07": the prefix and one more than the highest number that carries it (digits of at most 4 figures). */
export function nextPrefixedId(ids: readonly unknown[], prefix: string): string {
  let highest = 0;
  for (const id of ids) {
    const text = clean(id).toUpperCase();
    const digits = text.startsWith(prefix.toUpperCase()) ? text.slice(prefix.length) : '';
    if (/^\d{1,4}$/.test(digits)) highest = Math.max(highest, Number(digits));
  }
  return `${prefix}${String(highest + 1).padStart(2, '0')}`;
}
/** C-CFG-17: a free name: "name", else "name (2)", "name (3)"… (case ignored). */
export function freeName(taken: readonly string[], base: string): string {
  let candidate = base.trim();
  for (let suffix = 2; taken.some((name) => same(name, candidate)); suffix++) candidate = `${base.trim()} (${suffix})`;
  return candidate;
}

export const gatesOf = (copy: TemplateCopy, template: string): GateDraft[] => copy.gates.filter((gate) => same(gate.template, template)).sort((a, b) => a.sort - b.sort);
export const newGateId = (copy: TemplateCopy, template: string): string => nextPrefixedId(copy.gates.map((gate) => gate.id), `${template}-`);

/** R-CFG-29: the types a checkpoint requires, its closing type always among them, first. */
export function requiredWithClosing(required: unknown, closing: unknown): string[] {
  const first = clean(closing).toUpperCase();
  return [...(first === '' ? [] : [first]), ...splitCodes(required).filter((code) => code !== first)];
}
/** F-CFG-18: ticking a type requires it, ticking it again frees it; the closing type stays required. */
export function toggleRequired(gate: GateDraft, code: string): GateDraft {
  const key = clean(code).toUpperCase();
  const held = gate.required.includes(key);
  const next = held ? gate.required.filter((other) => other !== key) : [...gate.required, key];
  return { ...gate, required: requiredWithClosing(next, gate.closing) };
}
/** R-CFG-29: changing the level keeps only the active types of the new level (`levels`: level of each active type, by code). */
export function keepOfLevel(gate: GateDraft, level: string, levels: ReadonlyMap<string, string>): GateDraft {
  const keep = (code: string): boolean => levels.get(code) === level;
  const closing = keep(gate.closing) ? gate.closing : '';
  return { ...gate, level, closing, required: requiredWithClosing(gate.required.filter(keep), closing) };
}

/** F-CFG-17: a new template, empty or a copy of another one, with a free id and a free name. */
export function addTemplate(copy: TemplateCopy, prefix: string, name: string, from?: string): { copy: TemplateCopy; id: string } {
  const id = nextPrefixedId(copy.templates.map((template) => template.id), prefix);
  const template = { id, name: freeName(copy.templates.map((other) => other.name), name) };
  // F-CFG-17: the copy receives the checkpoints of its model, renumbered "<id>-01"… in their order.
  const copied = from === undefined ? [] : gatesOf(copy, from).map((gate, index) => ({ ...gate, id: `${id}-${String(index + 1).padStart(2, '0')}`, template: id, required: [...gate.required] }));
  return { copy: { templates: [...copy.templates, template], gates: [...copy.gates, ...copied] }, id };
}
/** Removing a template of the copy removes its checkpoints with it. */
export const removeTemplate = (copy: TemplateCopy, id: string): TemplateCopy => ({
  templates: copy.templates.filter((template) => !same(template.id, id)), gates: copy.gates.filter((gate) => !same(gate.template, id)),
});
/** R-CFG-28: the delivered checkpoints of a template, the types that are no longer active at their level left out; sorted 10, 20… */
export function defaultGates(template: string, defaults: readonly { name: string; level: string; closing: string; required: string[] }[], levels: ReadonlyMap<string, string>): GateDraft[] {
  return defaults.map((row, index) => {
    const keep = (code: string): boolean => levels.get(code.toUpperCase()) === row.level;
    const closing = keep(row.closing) ? row.closing.toUpperCase() : '';
    return {
      id: `${template}-${String(index + 1).padStart(2, '0')}`, template, name: row.name, level: row.level, closing,
      required: requiredWithClosing(splitCodes(row.required).filter(keep), closing), sort: (index + 1) * 10,
    };
  });
}

export interface LevelFacts {
  /** The levels a checkpoint can be evaluated on, and how each is named. */
  keys: readonly string[];
  label(key: string): string;
  /** The level of each active type, by code. */
  active: ReadonlyMap<string, string>;
}

/** R-CFG-29: what stands against the checkpoints of one template: one line per reason. */
export function gateProblems(copy: TemplateCopy, template: string, facts: LevelFacts): Line[] {
  const lines: Line[] = [];
  gatesOf(copy, template).forEach((gate, index) => {
    const name = clean(gate.name);
    const label = { position: String(index + 1).padStart(2, '0'), name, named: name === '' ? '' : ` (${name})` };
    if (name === '') lines.push({ key: 'checkpoints.problem.noName', params: label });
    const level = clean(gate.level).toUpperCase();
    if (!facts.keys.includes(level)) lines.push({ key: 'checkpoints.problem.level', params: { ...label, levels: facts.keys.map(facts.label).join(' or '), value: clean(gate.level) } });
    else if (gate.closing !== '' && facts.active.get(gate.closing) !== level) lines.push({ key: 'checkpoints.problem.closing', params: { ...label, level: facts.label(level), value: gate.closing } });
  });
  return lines;
}

/** How a stored template is used: by living records, and by deleted ones. */
export interface TemplateUse { living: number; deleted: number }

/** R-CFG-28: what stands against saving the copy as a whole. */
export function saveProblems(copy: TemplateCopy): Line[] {
  const lines: Line[] = [];
  const ids = new Set<string>();
  const names: string[] = [];
  for (const template of copy.templates) {
    const name = clean(template.name);
    if (name === '') lines.push({ key: 'checkpoints.problem.templateName', params: { id: template.id } });
    else if (names.some((other) => same(other, name))) lines.push({ key: 'checkpoints.problem.templateTwice', params: { name } });
    names.push(name);
    if (ids.has(template.id.toUpperCase())) lines.push({ key: 'checkpoints.problem.idTwice', params: { id: template.id } });
    ids.add(template.id.toUpperCase());
  }
  const gateIds = new Set<string>();
  for (const gate of copy.gates) {
    if (!ids.has(gate.template.toUpperCase())) lines.push({ key: 'checkpoints.problem.orphan', params: { id: gate.id, template: gate.template } });
    if (gateIds.has(gate.id.toUpperCase())) lines.push({ key: 'checkpoints.problem.idTwice', params: { id: gate.id } });
    gateIds.add(gate.id.toUpperCase());
  }
  return lines;
}

/** R-CFG-28: the stored templates the copy no longer holds and that cannot be deleted. */
export function deleteProblems(stored: readonly TemplateDraft[], copy: TemplateCopy, use: (id: string) => TemplateUse, defaultId: string | undefined): Line[] {
  const lines: Line[] = [];
  for (const template of stored) {
    if (copy.templates.some((kept) => same(kept.id, template.id))) continue;
    const used = use(template.id);
    if (defaultId !== undefined && same(template.id, defaultId)) lines.push({ key: 'checkpoints.problem.deleteDefault', params: { name: template.name } });
    else if (used.living > 0) lines.push({ key: 'checkpoints.problem.deleteFollowed', params: { name: template.name, count: used.living } });
    else if (used.deleted > 0) lines.push({ key: 'checkpoints.problem.deleteDeleted', params: { name: template.name, count: used.deleted } });
  }
  return lines;
}
