// The columns of a matrix: the fixed ones the user chose in the catalogue of
// the pack (R-SMX-06..08), then one per work-item type met, in the order of
// the catalogue, with the sub-item columns of each type (R-SMX-09..11, R-SMX-14).
// Pure: the catalogue, the sheet and the types are given.
import { clean } from '../util/text';
import type { FixedColumn, MatrixOptions, MatrixSheet, MatrixWords } from './options';

const fold = (text: unknown): string => clean(text).toLowerCase();

/** R-SMX-07: the columns of the catalogue a sheet offers, in catalogue order. */
export function offeredColumns(options: MatrixOptions, sheet: MatrixSheet): FixedColumn[] {
  const families = new Set(sheet.families);
  const codes = new Set(sheet.codes ?? []);
  const except = new Set(sheet.except ?? []);
  return options.columns.filter((column) => !except.has(column.code) && (families.has(column.family) || codes.has(column.code)));
}

export function columnByCode(options: MatrixOptions, code: unknown): FixedColumn | undefined {
  const wanted = fold(code);
  return wanted === '' ? undefined : options.columns.find((column) => fold(column.code) === wanted);
}

/** R-SMX-07: a key column of the sheet is always shown and never typed. */
export function isKeyColumn(sheet: MatrixSheet, code: string): boolean {
  return sheet.keys.some((key) => fold(key) === fold(code));
}

/**
 * R-SMX-06: the fixed columns shown. No choice stored: the delivered layout
 * (R-SMX-08). Else the codes stored, in their order, without those unknown,
 * repeated or not offered by the sheet; the key columns that are missing are
 * put back in front, in catalogue order.
 */
export function resolveLayout(options: MatrixOptions, sheet: MatrixSheet, stored: readonly string[] | undefined): FixedColumn[] {
  const offered = offeredColumns(options, sheet);
  const byCode = new Map(offered.map((column) => [fold(column.code), column]));
  const wanted = stored && stored.length > 0 ? stored : sheet.defaults;
  const out: FixedColumn[] = [];
  const seen = new Set<string>();
  for (const code of wanted) {
    const column = byCode.get(fold(code));
    if (!column || seen.has(column.code)) continue;
    seen.add(column.code);
    out.push(column);
  }
  const missing = offered.filter((column) => isKeyColumn(sheet, column.code) && !seen.has(column.code));
  return [...missing, ...out];
}

export const layoutCodes = (columns: readonly FixedColumn[]): string[] => columns.map((column) => column.code);

/** R-SMX-79: the codes of a stored layout the sheet no longer has (unknown, or not offered), once each. */
export function layoutDropped(options: MatrixOptions, sheet: MatrixSheet, stored: readonly string[] | undefined): string[] {
  const offered = new Set(offeredColumns(options, sheet).map((column) => fold(column.code)));
  const out: string[] = [];
  for (const code of stored ?? []) if (clean(code) !== '' && !offered.has(fold(code)) && !out.includes(clean(code))) out.push(clean(code));
  return out;
}

/** R-SMX-06: a layout equal to the delivered one is stored empty, so that it follows the pack. */
export function storedLayout(options: MatrixOptions, sheet: MatrixSheet, codes: readonly string[]): string[] {
  const resolved = layoutCodes(resolveLayout(options, sheet, codes));
  const delivered = layoutCodes(resolveLayout(options, sheet, undefined));
  return resolved.length === delivered.length && resolved.every((code, index) => code === delivered[index]) ? [] : resolved;
}

/** F-SMX-12 "Hide This Column": the layout without a column; a key column stays. */
export function layoutWithout(options: MatrixOptions, sheet: MatrixSheet, stored: readonly string[] | undefined, code: string): string[] {
  if (isKeyColumn(sheet, code)) return storedLayout(options, sheet, stored ?? []);
  const kept = layoutCodes(resolveLayout(options, sheet, stored)).filter((other) => fold(other) !== fold(code));
  return storedLayout(options, sheet, kept);
}

/** A list of columns typed one per line, by code or by header, whatever the case; the lines nobody knows are reported. */
export function codesFromLines(options: MatrixOptions, text: string): { codes: string[]; unknown: string[] } {
  const codes: string[] = [];
  const unknown: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = fold(raw);
    if (line === '') continue;
    const column = options.columns.find((other) => fold(other.code) === line || fold(other.header) === line);
    if (!column) unknown.push(clean(raw));
    else if (!codes.includes(column.code)) codes.push(column.code);
  }
  return { codes, unknown };
}

export interface TypeSeed {
  id: string;
  name: string;
  /** The rank in the catalogue; null sorts last (R-SMX-09). */
  sort: number | null;
  stageId: string;
}

/** R-SMX-09: the type columns in the order of the catalogue: by rank (none last), then by name. */
export function orderTypes<T extends TypeSeed>(types: readonly T[]): T[] {
  return [...types].sort((a, b) => {
    if (a.sort !== b.sort) return a.sort === null ? 1 : b.sort === null ? -1 : a.sort - b.sort;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id);
  });
}

/** R-SMX-10: a type is hidden with its stage; a type without stage is never hidden. */
export function isTypeHidden(stageId: string, hiddenStages: readonly string[]): boolean {
  const stage = fold(stageId);
  return stage !== '' && hiddenStages.some((hidden) => fold(hidden) === stage);
}

/**
 * R-SMX-11 (Smx_Index.OrderedTitles): the sub-item columns of a type are the titles met on its items, as the first
 * one spells them, a title once whatever its case: those of its checklist first, in its order, then the others as
 * met. A title of the checklist that no item carries has no column.
 */
export function subItemTitles(checklist: readonly string[], met: readonly string[]): string[] {
  const spelled = new Map<string, string>();
  for (const raw of met) {
    const title = clean(raw);
    if (title !== '' && !spelled.has(title.toLowerCase())) spelled.set(title.toLowerCase(), title);
  }
  const ordered = [...checklist.map((title) => clean(title).toLowerCase()).filter((key) => spelled.has(key)), ...spelled.keys()];
  return [...new Set(ordered)].map((key) => spelled.get(key)!);
}

/** R-SMX-14, R-SMX-28: "<stage> - <type>"; a type without stage says so. */
export function typeHeader(stageName: string, typeName: string, words: MatrixWords): string {
  return `${clean(stageName) === '' ? words.noStage : clean(stageName)} - ${clean(typeName)}`;
}

/** R-SMX-14: the bands over the columns: one per run of neighbours that share a band; a blank band breaks the run. */
export function bandRuns(bands: readonly string[], first = 0): { from: number; to: number; band: string }[] {
  const runs: { from: number; to: number; band: string }[] = [];
  for (let index = Math.max(0, first); index < bands.length; index++) {
    const band = clean(bands[index]);
    if (band === '') continue;
    const last = runs[runs.length - 1];
    if (last && last.band === band && last.to === index - 1) last.to = index;
    else runs.push({ from: index, to: index, band });
  }
  return runs;
}
