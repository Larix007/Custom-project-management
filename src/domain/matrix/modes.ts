// The modes of a matrix (R-SMX-26, R-SMX-27, C-SMX-21; the sub-item columns are the "Tasks" mode, C-SCH-48): which one is served
// when several are asked for, how it is named on the information line and in
// a saved view, and what choosing one does to the others. Pure; the modes
// themselves are data of the pack.
import type { MatrixMode } from './options';

/** What the user asked for: the modes switched on, and the sub-item columns. */
export interface ModeFlags {
  on: readonly string[];
  subItems: boolean;
}

const byPriority = (modes: readonly MatrixMode[]): MatrixMode[] => [...modes].sort((a, b) => b.priority - a.priority);

/** The lowest mode: served when nothing else is asked for ("Dates"). */
export function baseMode(modes: readonly MatrixMode[]): MatrixMode {
  return [...modes].sort((a, b) => a.priority - b.priority)[0]!;
}

export function modeByKey(modes: readonly MatrixMode[], key: unknown): MatrixMode {
  return modes.find((mode) => mode.key === key) ?? baseMode(modes);
}

/**
 * R-SMX-26: the mode served. The highest priority among those switched on; a
 * mode that is never served with the sub-item columns gives way when they are shown.
 */
export function servedMode(modes: readonly MatrixMode[], flags: ModeFlags): MatrixMode {
  const asked = new Set(flags.on);
  for (const mode of byPriority(modes)) {
    if (!asked.has(mode.key)) continue;
    if (flags.subItems && mode.withoutSubItems) continue;
    return mode;
  }
  return baseMode(modes);
}

/** C-SMX-21: the text a saved view keeps for the mode ("Comments + Tasks"); never a mode that excludes the sub-items with them. */
export function modeText(modes: readonly MatrixMode[], flags: ModeFlags, subItemsWord: string): string {
  const served = servedMode(modes, flags);
  return flags.subItems ? `${served.label} + ${subItemsWord}` : served.label;
}

const squash = (text: string): string => text.toLowerCase().replace(/\s+/g, '');

/**
 * The mode a stored text names, whatever its case and its blanks
 * ("comments+TASKS"). Undefined for an unknown text, and for a mode that
 * excludes the sub-items asked with them: the caller serves the base mode.
 */
export function modeFromText(modes: readonly MatrixMode[], text: string, subItemsWord: string): { mode: MatrixMode; subItems: boolean } | undefined {
  const wanted = squash(text);
  if (wanted.length === 0) return { mode: baseMode(modes), subItems: false };
  for (const mode of modes) {
    if (squash(mode.label) === wanted) return { mode, subItems: false };
    if (squash(`${mode.label}+${subItemsWord}`) === wanted) return mode.withoutSubItems ? undefined : { mode, subItems: true };
  }
  return undefined;
}

/** The canonical spelling of a stored mode text; the base mode for an unknown one. */
export function normalMode(modes: readonly MatrixMode[], text: string, subItemsWord: string): string {
  const read = modeFromText(modes, text, subItemsWord);
  const mode = read?.mode ?? baseMode(modes);
  return read?.subItems ? `${mode.label} + ${subItemsWord}` : mode.label;
}

/**
 * R-SMX-26: the label of the information line. The base mode alone says
 * nothing; with the sub-item columns every mode is named ("Showing: Dates + Tasks").
 */
export function modeLabel(modes: readonly MatrixMode[], mode: MatrixMode, subItems: boolean, showing: string, subItemsWord: string): string {
  if (mode.key === baseMode(modes).key && !subItems) return '';
  return `${showing} ${mode.infoLabel ?? mode.label}${subItems ? ` + ${subItemsWord}` : ''}`;
}

export interface ModeChoice {
  mode: string;
  subItems: boolean;
  /** True when the sub-item columns were turned off to serve the mode (R-SMX-27): the user is told. */
  subItemsTurnedOff: boolean;
}

/** R-SMX-27: choosing a mode; one that is never served with the sub-item columns turns them off. */
export function chooseMode(modes: readonly MatrixMode[], key: string, subItems: boolean): ModeChoice {
  const mode = modeByKey(modes, key);
  const off = subItems && mode.withoutSubItems === true;
  return { mode: mode.key, subItems: off ? false : subItems, subItemsTurnedOff: off };
}

/** R-SMX-27: turning the sub-item columns on while a mode excludes them serves the base mode instead. */
export function chooseSubItems(modes: readonly MatrixMode[], key: string, subItems: boolean): { mode: string; subItems: boolean } {
  const mode = modeByKey(modes, key);
  return { mode: subItems && mode.withoutSubItems ? baseMode(modes).key : mode.key, subItems };
}

/** True when the mode shows a field of the item rather than its date: Delete then empties the field (R-SMX-63). */
export function showsField(mode: MatrixMode): boolean {
  return mode.kind === 'text' || mode.kind === 'lead' || mode.kind === 'amount';
}
