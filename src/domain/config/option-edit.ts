// The gestures of the structured editor of the options (architecture § 8 bis
// D): a value checked against what its feature declares before it is written,
// an item added to a list, moved or removed, and — as an advanced fallback —
// a whole option given as text, checked the same way. Pure: each function
// changes a draft of the overrides or answers with a refusal a user reads.
import type { WorkspaceOverrides } from '../model/pack';
import type { Refusal } from '../model/records';
import { blankLike, declaredSpec, optionProblem, optionProblems, specOf, type FeatureOptions, type OptionWorld } from './option-schema';
import { optionAt, setOptionNode, type OptionPath } from './options';

type Features = Record<string, unknown>;

export interface OptionEditContext {
  delivered: Features;
  effective: Features;
  /** What the feature of the path declares, if it declares anything. */
  declared?: FeatureOptions;
  world: OptionWorld;
  /** How an option is named in a refusal (its declared label in the language of the user). */
  name?(path: OptionPath): string;
}

const nameOf = (context: OptionEditContext, path: OptionPath): string => context.name?.(path) ?? path.slice(1).join(' › ');

/** Null when the value suits the option at this path (declared spec, else the shape of the current value). */
export function optionValueProblem(context: OptionEditContext, path: OptionPath, value: unknown): Refusal | null {
  const steps = path.slice(1);
  const spec = specOf(context.declared?.specs, steps, optionAt(context.effective, path) ?? value);
  return optionProblem(spec, value, context.world, nameOf(context, path));
}

export type ListChange = { op: 'add' } | { op: 'remove'; index: number } | { op: 'move'; index: number; delta: number };

/** Adds an empty item at the end of a list, removes one or moves one; the list must still suit its declared bounds. */
export function changeOptionList(draft: WorkspaceOverrides, context: OptionEditContext, path: OptionPath, change: ListChange): Refusal | null {
  const current = optionAt(context.effective, path);
  if (!Array.isArray(current)) return { code: 'CONFIG_UNKNOWN_OPTION', message: 'This option does not exist.' };
  const steps = path.slice(1);
  const next = [...current] as unknown[];
  if (change.op === 'add') {
    const deliveredList = optionAt(context.delivered, path);
    const sample = current[current.length - 1] ?? (Array.isArray(deliveredList) ? deliveredList[0] : undefined) ?? '';
    next.push(blankLike(sample, declaredSpec(context.declared?.specs, [...steps, next.length])));
  } else if (change.op === 'remove') {
    if (change.index < 0 || change.index >= next.length) return { code: 'CONFIG_UNKNOWN_OPTION', message: 'This option does not exist.' };
    next.splice(change.index, 1);
  } else {
    const to = change.index + change.delta;
    if (change.index < 0 || change.index >= next.length || to < 0 || to >= next.length) return null;
    next.splice(to, 0, ...next.splice(change.index, 1));
  }
  const problem = optionProblem(specOf(context.declared?.specs, steps, next), next, context.world, nameOf(context, path));
  if (problem) return problem;
  // Removing or moving keeps values that were already sound; an item added is completed afterwards, like a new row.
  return setOptionNode(draft, context.delivered, context.effective, path, next);
}

/**
 * The advanced fallback: a whole option (a top-level key of a feature) given
 * as text. It must read as a value of the same shape and pass every check of
 * the structured editor.
 */
export function applyOptionText(draft: WorkspaceOverrides, context: OptionEditContext, path: OptionPath, text: string): Refusal | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { code: 'OPTION_JSON', message: `This text is not a value that can be read: ${error instanceof Error ? error.message : String(error)}`, params: { problem: error instanceof Error ? error.message : String(error) } };
  }
  const current = optionAt(context.effective, path);
  const shape = (node: unknown): string => (Array.isArray(node) ? 'list' : node === null ? 'null' : typeof node);
  if (current === undefined) return { code: 'CONFIG_UNKNOWN_OPTION', message: 'This option does not exist.' };
  if (shape(current) !== shape(value)) return { code: 'OPTION_TYPE', message: `${nameOf(context, path)}: this value does not suit the option.`, params: { name: nameOf(context, path) } };
  const problems = optionProblems(context.declared?.specs, value, context.world, path.slice(1));
  if (problems.length > 0) return problems[0]!;
  return setOptionNode(draft, context.delivered, context.effective, path, value);
}
