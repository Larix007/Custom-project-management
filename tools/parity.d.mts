// Types of tools/parity.mjs, for the Vitest suite (tests/tools/parity.test.ts).
export interface InventoryEntry { id: string; kind: string; area: string; title: string; file: string; line: number }
export interface MatrixRow { id: string; kind: string; area: string; title: string; status: string; module: string; test: string; note: string }
export interface Citation { key: string; written: string; line: number }
export interface CodeCitation extends Citation { file: string; isTest: boolean }
export interface MarkChanges { done: string[]; partial: string[]; keptManual: string[]; keptPartial: string[];
  doneWithoutTest: string[]; doneNotCited: string[] }
type Log = (line: string) => void;

export const COLUMNS: string[];
export const DEFAULT_STATUS: string;
export const STATUSES: string[];
export const MANUAL_STATUSES: Set<string>;
export const NO_TEST_NOTE: string;
export function idKey(id: string): string;
export function splitTableRow(line: string): string[];
export function parseInventory(text: string, file?: string):
  { entries: InventoryEntry[]; unparsed: { file: string; line: number; text: string }[] };
export function parseCsv(text: string): string[][];
export function csvField(value: unknown): string;
export function toCsv(rows: MatrixRow[]): string;
export function parseMatrix(text: string): MatrixRow[];
export function mergeMatrix(entries: Pick<InventoryEntry, 'id' | 'kind' | 'area' | 'title'>[], existingRows: MatrixRow[]):
  { rows: MatrixRow[]; added: string[]; vanished: string[]; duplicates: InventoryEntry[] };
export function findCitations(text: string): Citation[];
export function scanCode(root: string): CodeCitation[];
export function applyMarks(rows: MatrixRow[], citations: CodeCitation[]): MarkChanges;
export function crossTable<T extends object>(rows: T[], rowField: keyof T & string, colField: keyof T & string, fixedColumns?: string[]): string;
export function summaryTable(rows: MatrixRow[], groupBy: 'area' | 'kind'): string;
export function runExtract(root: string, log?: Log): number;
export function runCheck(root: string, log?: Log): number;
export function runMark(root: string, log?: Log): number;
export function expandIds(text: string): string[];
export function applySet(rows: MatrixRow[], ids: string[], status: string, note?: string):
  { changed: string[]; unchanged: string[]; unknown: string[]; badStatus: boolean };
export function runSet(root: string, change: { ids: string[]; status: string; note?: string }, log?: Log): number;
