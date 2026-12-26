// The schema of the options of a feature (architecture § 8 bis D, "maximum
// configuration"): each feature declares what its options are — type, bounds,
// choices, a name and a help text in both languages — and the configuration
// screen builds a structured editor from it. What a feature does not declare
// is still edited by its shape (a switch, a number, a text, a colour, a list
// of items), never as free text; names of entities, lists and settings are
// checked against the pack. Pure: no feature is named here.
import type { Refusal } from '../model/records';

export interface Bilingual { en: string; fr: string }

/** `name`: a name of the pack whatever it names (an entity, a list, a setting, a view), where the key alone does not say which. */
export type OptionType = 'bool' | 'number' | 'text' | 'choice' | 'color' | 'entity' | 'list' | 'setting' | 'view' | 'name' | 'items';

export interface OptionSpec {
  type: OptionType;
  label: Bilingual;
  help?: Bilingual;
  /** number */
  min?: number;
  max?: number;
  integer?: boolean;
  /** text */
  maxLength?: number;
  required?: boolean;
  /** choice (and the items of a list of choices) */
  choices?: readonly { value: string; label?: Bilingual }[];
  /** items: how many the list holds, and whether one may come twice */
  minItems?: number;
  maxItems?: number;
  unique?: boolean;
  /** The wiring of the pack (which entity, which field): shown apart, for who adapts the pack. */
  advanced?: boolean;
}

/**
 * By path under the feature ("alerts.percent", "modes.*.priority"; `*` stands
 * for one step: an item of a list or a free key). The path of a list itself
 * carries an `items` spec, the path of its items (`….*`) what one item is.
 */
export type OptionSchema = Readonly<Record<string, OptionSpec>>;

/** What a feature declares of its options: their specs, and the values the engine takes when the pack gives none. */
export interface FeatureOptions {
  specs: OptionSchema;
  /** By key of the feature: the engine default of an option a pack may leave out; it is then offered in the editor. */
  defaults?: Readonly<Record<string, unknown>>;
}

export const both = (en: string, fr: string): Bilingual => ({ en, fr });
const choice = (value: string, en?: string, fr?: string): { value: string; label?: Bilingual } => (en === undefined ? { value } : { value, label: both(en, fr ?? en) });
export const choices = (...values: (string | [string, string, string])[]): { value: string; label?: Bilingual }[] =>
  values.map((value) => (typeof value === 'string' ? choice(value) : choice(value[0], value[1], value[2])));

/** The options of a feature with the engine defaults the pack leaves out, so that they are shown and changed like the others. */
export function withOptionDefaults(feature: unknown, declared: FeatureOptions | undefined): unknown {
  if (!declared?.defaults || typeof feature !== 'object' || feature === null || Array.isArray(feature)) return feature;
  const result: Record<string, unknown> = { ...(feature as Record<string, unknown>) };
  for (const [key, value] of Object.entries(declared.defaults)) if (result[key] === undefined) result[key] = value;
  return result;
}

/** What the names an option may hold are checked against. */
export interface OptionWorld {
  entities: readonly string[];
  lists: readonly string[];
  settings: readonly string[];
  views: readonly string[];
}

export type OptionSteps = readonly (string | number)[];

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

function matches(pattern: string, steps: OptionSteps): boolean {
  const parts = pattern.split('.');
  if (parts.length !== steps.length) return false;
  return parts.every((part, index) => part === '*' || (typeof steps[index] === 'string' && part === steps[index]));
}

/** The declared spec of a path under a feature (an exact path wins over a pattern). */
export function declaredSpec(schema: OptionSchema | undefined, steps: OptionSteps): OptionSpec | undefined {
  if (!schema) return undefined;
  const exact = steps.every((step) => typeof step === 'string') ? schema[steps.join('.')] : undefined;
  if (exact) return exact;
  for (const [pattern, spec] of Object.entries(schema)) if (pattern.includes('*') && matches(pattern, steps)) return spec;
  return undefined;
}

/** "soonDays" → "Soon days": the name of an option nothing declares. */
export function humanName(key: string | number): string {
  const text = String(key).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return text.length > 0 ? text[0]!.toUpperCase() + text.slice(1) : String(key);
}

/** What an undeclared value is, from its shape and from the conventions of the packs (…Entity, …List, …Setting, fields.…). */
export function inferredSpec(steps: OptionSteps, value: unknown): OptionSpec {
  const last = [...steps].reverse().find((step) => typeof step === 'string') ?? '';
  const name = humanName(last);
  const label = { en: name, fr: name };
  if (Array.isArray(value)) return { type: 'items', label };
  if (typeof value === 'boolean') return { type: 'bool', label };
  if (typeof value === 'number') return { type: 'number', label };
  const text = typeof value === 'string' ? value : '';
  if (HEX.test(text)) return { type: 'color', label };
  const key = String(last);
  const wiring = steps.some((step) => typeof step === 'string' && /fields$/i.test(step));
  if (/(^e|E)ntity$/.test(key)) return { type: 'entity', label, advanced: true };
  if (/List$/.test(key)) return { type: 'list', label, advanced: true };
  if (key === 'list') return { type: 'name', label, advanced: true };
  // The key of a setting may be one a screen keeps for itself, which no pack declares: a text of the wiring.
  if (/Setting$/.test(key)) return { type: 'text', label, advanced: true };
  return { type: 'text', label, ...(wiring || /(^r|R)ole$|^roles$/.test(key) ? { advanced: true } : {}) };
}

/** The spec an option is edited and checked with: what the feature declares, else what its shape says. */
export function specOf(schema: OptionSchema | undefined, steps: OptionSteps, value: unknown): OptionSpec {
  return declaredSpec(schema, steps) ?? inferredSpec(steps, value);
}

const refusal = (code: string, message: string, params: Record<string, unknown>): Refusal => ({ code, message, params });

/** Null when the value suits the option; else a refusal a user can read. */
export function optionProblem(spec: OptionSpec, value: unknown, world: OptionWorld, name: string): Refusal | null {
  const known = (kind: string, names: readonly string[]): Refusal | null => {
    if (typeof value !== 'string') return refusal('OPTION_TYPE', `${name}: a name is expected.`, { name });
    if (value === '') return spec.required ? refusal('OPTION_REQUIRED', `${name}: a value is required.`, { name }) : null;
    return names.some((item) => item.toLowerCase() === value.toLowerCase()) ? null
      : refusal('OPTION_UNKNOWN', `${name}: '${value}' is not a known ${kind}.`, { name, value, kind });
  };
  switch (spec.type) {
    case 'bool':
      return typeof value === 'boolean' ? null : refusal('OPTION_TYPE', `${name}: yes or no is expected.`, { name });
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return refusal('OPTION_NUMBER', `${name}: a number is expected.`, { name });
      if (spec.integer && !Number.isInteger(value)) return refusal('OPTION_INTEGER', `${name}: a whole number is expected.`, { name });
      if (spec.min !== undefined && value < spec.min) return refusal('OPTION_MIN', `${name}: ${value} is below ${spec.min}, the lowest value allowed.`, { name, value, min: spec.min });
      if (spec.max !== undefined && value > spec.max) return refusal('OPTION_MAX', `${name}: ${value} is above ${spec.max}, the highest value allowed.`, { name, value, max: spec.max });
      return null;
    }
    case 'text': {
      if (typeof value !== 'string') return refusal('OPTION_TYPE', `${name}: a text is expected.`, { name });
      if (spec.required && value.trim() === '') return refusal('OPTION_REQUIRED', `${name}: a value is required.`, { name });
      const max = spec.maxLength ?? 100000;
      return value.length > max ? refusal('OPTION_LENGTH', `${name}: at most ${max} characters.`, { name, max }) : null;
    }
    case 'choice': {
      const values = (spec.choices ?? []).map((choice) => choice.value);
      return typeof value === 'string' && values.includes(value) ? null
        : refusal('OPTION_CHOICE', `${name}: '${String(value)}' is not one of ${values.join(', ')}.`, { name, value: String(value), choices: values.join(', ') });
    }
    case 'color':
      return typeof value === 'string' && (HEX.test(value) || (value === '' && !spec.required)) ? null
        : refusal('OPTION_COLOR', `${name}: a colour is written #RRGGBB.`, { name });
    case 'entity': return known('entity', world.entities);
    case 'list': return known('list', world.lists);
    case 'setting': return known('setting', world.settings);
    case 'view': return known('view', world.views);
    case 'name': return known('name of the pack', [...world.entities, ...world.lists, ...world.settings, ...world.views]);
    case 'items': {
      if (!Array.isArray(value)) return refusal('OPTION_TYPE', `${name}: a list is expected.`, { name });
      if (spec.minItems !== undefined && value.length < spec.minItems) return refusal('OPTION_MIN_ITEMS', `${name}: at least ${spec.minItems} item(s).`, { name, min: spec.minItems });
      if (spec.maxItems !== undefined && value.length > spec.maxItems) return refusal('OPTION_MAX_ITEMS', `${name}: at most ${spec.maxItems} item(s).`, { name, max: spec.maxItems });
      if (spec.unique && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) return refusal('OPTION_TWICE', `${name}: the same item comes twice.`, { name });
      return null;
    }
  }
}

/** Every problem of the options of a feature (or of a part of them, `at` saying where it sits): empty when they are sound. */
export function optionProblems(schema: OptionSchema | undefined, value: unknown, world: OptionWorld, at: OptionSteps = []): Refusal[] {
  const problems: Refusal[] = [];
  const walk = (node: unknown, steps: OptionSteps): void => {
    if (node === null || node === undefined) return;
    const isGroup = typeof node === 'object' && !Array.isArray(node);
    if (!isGroup && steps.length > 0) {
      const problem = optionProblem(specOf(schema, steps, node), node, world, steps.join(' › '));
      if (problem) problems.push(problem);
    }
    if (Array.isArray(node)) node.forEach((item, index) => walk(item, [...steps, index]));
    else if (isGroup) for (const [key, child] of Object.entries(node as Record<string, unknown>)) walk(child, [...steps, key]);
  };
  walk(value, at);
  return problems;
}

/** An empty item of the same shape: what "add" puts at the end of a list. */
export function blankLike(sample: unknown, spec?: OptionSpec): unknown {
  if (spec?.type === 'choice') return spec.choices?.[0]?.value ?? '';
  if (spec?.type === 'number') return spec.min ?? 0;
  if (spec?.type === 'bool') return false;
  if (Array.isArray(sample)) return [];
  if (typeof sample === 'object' && sample !== null) return Object.fromEntries(Object.entries(sample).map(([key, child]) => [key, blankLike(child)]));
  return typeof sample === 'number' ? 0 : typeof sample === 'boolean' ? false : '';
}
