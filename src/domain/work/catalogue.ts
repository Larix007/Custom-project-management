// The small rules of the catalogues around the work items (ports of
// Dom_Rules): stages, milestones, identifiers and names of templates, the
// neighbour of an element in a display order.
import type { Refusal } from '../model/records';
import { clean } from '../util/text';
import { splitCodes } from './deps/graph';
import { workRefusal } from './messages';

/** R-SCH-17: a colour reads #RRGGBB; the # is added when missing, the digits stored in lower case. Null when it is none. */
export function normalizeColor(value: unknown): string | null {
  const text = clean(value).replace(/^#/, '');
  return /^[0-9a-fA-F]{6}$/.test(text) ? `#${text.toLowerCase()}` : null;
}

/** R-SCH-17: a stage has a name and a colour. */
export function stageProblem(name: unknown, color: unknown, colorRequired = false): Refusal | null {
  if (clean(name) === '') return workRefusal('WORK_STAGE_NAME');
  // R-CFG-27 (Dom_Rules.StageProblem): where the colour is required, a blank one is no colour either.
  if ((colorRequired || clean(color) !== '') && normalizeColor(color) === null) return workRefusal('WORK_COLOR', { name: clean(name), value: clean(color) });
  return null;
}

/** R-SCH-17: the identifier of a new stage: one more than the highest, never one already delivered (prefix S, floor 6: S07). */
export function nextStageId(ids: readonly unknown[], prefix = 'S', floor = 6): string {
  let highest = floor;
  for (const id of ids) {
    const text = clean(id).toUpperCase();
    const digits = text.startsWith(prefix.toUpperCase()) ? text.slice(prefix.length) : '';
    if (/^\d{1,4}$/.test(digits)) highest = Math.max(highest, Number(digits));
  }
  return `${prefix}${String(highest + 1).padStart(2, '0')}`;
}

/** R-SCH-17: "01 - Sourcing Strategy". */
export const stageLabel = (rank: number, name: string): string => `${String(rank).padStart(2, '0')} - ${name}`;

/** R-SCH-18: "TPL-07": one more than the highest number that carries the prefix. */
export function nextPrefixedId(ids: readonly unknown[], prefix: string): string {
  let highest = 0;
  for (const id of ids) {
    const text = clean(id).toUpperCase();
    const digits = text.startsWith(prefix.toUpperCase()) ? text.slice(prefix.length) : '';
    if (/^\d+$/.test(digits)) highest = Math.max(highest, Number(digits));
  }
  return `${prefix}${String(highest + 1).padStart(2, '0')}`;
}

/** R-SCH-18: a free name: "name", else "name (2)", "name (3)"… (case ignored). */
export function freeName(taken: readonly string[], base: string): string {
  const has = (candidate: string): boolean => taken.some((name) => name.trim().toLowerCase() === candidate.toLowerCase());
  let candidate = base.trim();
  for (let suffix = 2; has(candidate); suffix++) candidate = `${base.trim()} (${suffix})`;
  return candidate;
}

/** R-SCH-18: the types a milestone requires, its closing type always the first. */
export function requiredWithClosing(required: unknown, closing: unknown): string[] {
  const first = clean(closing).toUpperCase();
  return [...(first === '' ? [] : [first]), ...splitCodes(required).filter((code) => code !== first)];
}

/** R-SCH-18: only the active types of the level of the milestone are kept (`levels`: level of each active type, by code). */
export const keepCodesOfLevel = (codes: unknown, level: string, levels: ReadonlyMap<string, string>): string[] => splitCodes(codes).filter((code) => levels.get(code) === level);

/** R-SCH-19: a milestone has a name, a known level, and a closing type that is empty or an active type of its level. */
export function milestoneProblem(
  input: { name: unknown; level: unknown; closing: unknown }, levelKeys: readonly string[], activeLevels: ReadonlyMap<string, string>, levelLabel: (key: string) => string,
): Refusal | null {
  const name = clean(input.name);
  if (name === '') return workRefusal('WORK_MILESTONE_NAME');
  const level = clean(input.level).toUpperCase();
  if (!levelKeys.includes(level)) return workRefusal('WORK_MILESTONE_LEVEL', { name, level: clean(input.level), levels: levelKeys.map(levelLabel).join(' or ') });
  const code = clean(input.closing).toUpperCase();
  if (code !== '' && activeLevels.get(code) !== level) return workRefusal('WORK_MILESTONE_CLOSING_LEVEL', { name, level: levelLabel(level), code });
  return null;
}

/** R-SCH-20: the neighbour of an element in a display order: the one before (-1) or after (+1); none at the ends. */
export function neighbour<T>(ordered: readonly T[], index: number, direction: -1 | 1): T | undefined {
  const other = index + direction;
  return index >= 0 && index < ordered.length && other >= 0 && other < ordered.length ? ordered[other] : undefined;
}

/** R-SCH-16: a flag is written "Yes" or left empty, never "No". */
export const yesOrEmpty = (flag: unknown): 'Yes' | '' => (flag === true || /^(yes|true|1)$/i.test(clean(flag)) ? 'Yes' : '');
