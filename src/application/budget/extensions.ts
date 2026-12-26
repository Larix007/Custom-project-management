// The cells of a pivot view another feature owns (the total of a scenario, a
// subtotal, the lines of the draft of a snapshot): the grid itself writes
// entries only, and locks the rest. A feature registers an extension for the
// workspace; the grid asks the extensions before it locks a cell, hands them
// what is typed in their cells, and lets them answer a double click. The
// grid imports no feature: it knows this registry only.
import type { LedgerEntry } from '../../domain/budget/entries';
import type { BudgetServices } from './context';
import type { PivotModel, PivotRow } from './pivot-model';

/** A value typed in a cell: cents, or null for a blank. */
export interface ExtensionInput { row: PivotRow; index: number; value: number | null }
export interface ExtensionRefusal {
  rowId: string;
  column: number;
  reason: string;
  /**
   * Absent: refused, and the whole gesture with it. 'left': only this cell is left out, the rest of the gesture is
   * written and the report counts it (R-BUD-77). 'answered': the extension speaks itself (its window is open, or it
   * said why nothing changes): the grid must not say the cell was written.
   */
  outcome?: 'left' | 'answered';
}

export interface CellExtension {
  id: string;
  /**
   * Whether the cell is its own (the grid would lock it otherwise). `hint`
   * says how it is typed; `marked` draws attention to it; `locked` is the
   * reason it takes no typing though it is its own (a double click then asks
   * `opened`, as on any cell that is not typed).
   */
  takes(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): { hint?: string; marked?: boolean; locked?: string } | undefined;
  /**
   * What was typed in its cells by ONE gesture: it writes, asks (its own
   * dialog) or refuses each cell with its reason. `others` is true when the
   * gesture also changes cells that are not its own.
   */
  typed(services: BudgetServices, model: PivotModel, inputs: readonly ExtensionInput[], others: boolean): ExtensionRefusal[];
  /** Why the WHOLE gesture is refused, its other cells included (a paste that reaches a total): nothing is written then. */
  refusesGesture?(services: BudgetServices, model: PivotModel, inputs: readonly ExtensionInput[], others: boolean): string | undefined;
  /** A double click on one of its cells: true when it answered. */
  opened?(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): boolean;
  /**
   * R-BUD-46: a line of the list of what a cell adds up whose entry is its own (an adjustment):
   * true when it opened its own window on it. The list never opens such an entry as a plain record.
   */
  opensEntry?(services: BudgetServices, model: PivotModel, entry: LedgerEntry): boolean;
  /**
   * R-BUD-75: true when the total of the computed scenario would take a month typed in this view, its total
   * shown or not (the notice says how it is typed, or that it is typed there once shown).
   */
  typesTotal?(services: BudgetServices, model: PivotModel, shows: { computed: boolean; snapshot: boolean; typed: boolean }): boolean;
  /** What it adds to the notice above the grid ('' for nothing); `shows` says which natures of scenario the view holds. */
  notice?(services: BudgetServices, model: PivotModel, shows: { computed: boolean; snapshot: boolean; typed: boolean }): string;
}

const registries = new WeakMap<object, CellExtension[]>();

/** Registers an extension for a workspace (its store); returns how to remove it. An extension of the same id is replaced. */
export function registerCellExtension(store: object, extension: CellExtension): () => void {
  const held = (registries.get(store) ?? []).filter((candidate) => candidate.id !== extension.id);
  registries.set(store, [...held, extension]);
  return () => { registries.set(store, (registries.get(store) ?? []).filter((candidate) => candidate !== extension)); };
}

/** The extension that takes a cell, if any (the first registered wins). */
export function cellExtension(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): { extension: CellExtension; hint?: string; marked?: boolean; locked?: string } | undefined {
  for (const extension of registries.get(services.store) ?? []) {
    const taken = extension.takes(services, model, row, index);
    if (taken) return { extension, ...taken };
  }
  return undefined;
}

/**
 * The cells of a gesture that belong to extensions, handed to them; the
 * others are returned for the grid to write. `refusals` are the cells an
 * extension refused, with their reason; `left`, those it leaves out of a
 * gesture that is written; `answered`, true when it asks or tells by itself.
 */
export function typedInExtensions(services: BudgetServices, model: PivotModel, inputs: readonly { rowId: string; column: number; value: number | null }[]): { rest: { rowId: string; column: number; value: number | null }[]; refusals: ExtensionRefusal[]; left: ExtensionRefusal[]; answered: boolean; taken: number } {
  const rest: { rowId: string; column: number; value: number | null }[] = [];
  const byExtension = new Map<CellExtension, ExtensionInput[]>();
  for (const input of inputs) {
    const row = model.rows.find((candidate) => candidate.id === input.rowId);
    const found = row ? cellExtension(services, model, row, input.column) : undefined;
    if (!row || !found) { rest.push(input); continue; }
    byExtension.set(found.extension, [...(byExtension.get(found.extension) ?? []), { row, index: input.column, value: input.value }]);
  }
  for (const [extension, own] of byExtension) {
    const reason = extension.refusesGesture?.(services, model, own, rest.length > 0 || byExtension.size > 1);
    if (reason) return { rest: [], refusals: inputs.map((input) => ({ rowId: input.rowId, column: input.column, reason })), left: [], answered: false, taken: inputs.length };
  }
  const refusals: ExtensionRefusal[] = [];
  let taken = 0;
  for (const [extension, own] of byExtension) {
    taken += own.length;
    refusals.push(...extension.typed(services, model, own, rest.length > 0 || byExtension.size > 1));
  }
  const answered = refusals.some((refusal) => refusal.outcome === 'answered');
  return { rest, refusals: refusals.filter((refusal) => refusal.outcome === undefined), left: refusals.filter((refusal) => refusal.outcome === 'left'), answered, taken };
}

/** A double click on a cell: true when an extension answered. */
export function openedInExtension(services: BudgetServices, model: PivotModel, row: PivotRow, index: number): boolean {
  const found = cellExtension(services, model, row, index);
  if (found?.extension.opened?.(services, model, row, index)) return true;
  // A cell no extension takes may still be one an extension explains (the line of a snapshot that is read-only).
  return (registries.get(services.store) ?? []).some((extension) => extension !== found?.extension && !!extension.opened?.(services, model, row, index));
}

/** R-BUD-46: an entry a feature owns, opened from the list of a cell: true when an extension opened its window. */
export function entryOpenedInExtension(services: BudgetServices, model: PivotModel, entry: LedgerEntry): boolean {
  return (registries.get(services.store) ?? []).some((extension) => !!extension.opensEntry?.(services, model, entry));
}

/** R-BUD-75: an extension types the total of the computed scenario in this view. */
export function totalTypedIn(services: BudgetServices, model: PivotModel, shows: { computed: boolean; snapshot: boolean; typed: boolean }): boolean {
  return (registries.get(services.store) ?? []).some((extension) => extension.typesTotal?.(services, model, shows) === true);
}

/** What the extensions add to the notice above the grid. */
export function extensionNotices(services: BudgetServices, model: PivotModel, shows: { computed: boolean; snapshot: boolean; typed: boolean }): string[] {
  return (registries.get(services.store) ?? []).map((extension) => extension.notice?.(services, model, shows) ?? '').filter((text) => text !== '');
}
