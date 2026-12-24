// The suppliers of several lines set in one gesture (the Suppliers step of a
// guide — F-CFG-32, R-CFG-41): which lines are written, what the form shows
// for each role, and the write itself, which the rules of the sourcing lines
// do (the guide adds none).
import { refused, type Rec, type Result } from '../../domain/model/records';
import type { SourcingOptions } from '../../domain/work/options-parts';
import { clean, isBlank } from '../../domain/util/text';
import { contextOf, type WorkServices } from '../work/context';
import { massRoleSuppliers } from '../work/mass';
import { sourcingLines } from '../work/sourcing-rules';
import { isClosedLine, type LineOptions } from './lines';

/** Rows of suppliers a role shows in the form (Dom_GuideSuppliers.ROLE_ROWS). */
export const ROLE_ROWS = 3;

export interface RolePick { supplier: string; share: string }
export interface RoleState { role: string; label: string; picks: RolePick[]; mixed: boolean; most: number }
export interface SupplierTargets { options: SourcingOptions; written: string[]; closed: number; projects: number; roles: RoleState[] }

/** R-CFG-41: among several lines the closed ones are left out; one line alone is written whatever its status. */
export function leavesOut(selected: number, closed: boolean): boolean {
  return selected > 1 && closed;
}

/** R-CFG-41: true when every line has the same suppliers with the same shares in a role (none at all is a role like another). */
export function sameRole(keys: readonly string[]): boolean {
  return keys.every((key) => key === keys[0]);
}

export function roleKey(picks: readonly RolePick[]): string {
  return picks.map((pick) => `${pick.supplier.toLowerCase()}=${picks.length === 1 ? '' : pick.share}`).join('|');
}

type Services = WorkServices;

/** What the form of Set suppliers… starts from, for the lines selected. */
export function supplierTargets(services: Services, lines: LineOptions | undefined, lineIds: readonly string[]): Result<SupplierTargets> {
  const ctx = contextOf(services);
  const options = ctx?.options.sourcing;
  if (!ctx || !options) return refused({ code: 'GUIDE_NO_SOURCING', message: 'This workspace has no suppliers by line.' });
  const level = ctx.levels.find((candidate) => candidate.key === options.level) ?? ctx.levels[ctx.levels.length - 1]!;
  const table = services.store.table(level.entity);
  const living = lineIds.map((id) => table.get(id)).filter((rec) => rec !== undefined && !services.store.isHidden(level.entity, rec.id)).map((rec) => rec!);
  if (living.length === 0 || living.length < lineIds.length) return refused({ code: 'GUIDE_LINE_GONE', message: 'A line selected was deleted meanwhile: select again.' });
  const closedOf = (rec: Rec): boolean => (lines ? isClosedLine(lines, rec) : false);
  const written = living.filter((rec) => !leavesOut(living.length, closedOf(rec)));
  const closed = living.length - written.length;
  if (written.length === 0) return refused({ code: 'GUIDE_ALL_CLOSED', params: { count: closed }, message: `The ${closed} lines selected are closed. Nothing was changed.` });
  const f = options.fields;
  const roles: RoleState[] = services.lists.values(options.roleList).filter((value) => value.active !== false).map((value) => {
    const perLine = written.map((rec) => sourcingLines(services.store, options, rec.id)
      .filter((line) => clean(line[f.role]).toUpperCase() === value.value.toUpperCase() && !isBlank(line[f.supplier]))
      .map((line) => ({ supplier: clean(line[f.supplier]), share: f.share && !isBlank(line[f.share]) ? String(line[f.share]) : '' })));
    const same = sameRole(perLine.map(roleKey));
    return { role: value.value, label: value.label ?? value.value, picks: same ? perLine[0] ?? [] : [], mixed: !same, most: Math.max(0, ...perLine.map((picks) => picks.length)) };
  });
  const parentField = lines?.parent;
  const projects = new Set(written.map((rec) => (parentField ? clean(rec[parentField]) : ''))).size;
  return { ok: true, value: { options, written: written.map((rec) => rec.id), closed, projects, roles } };
}

export interface SuppliersOutcome { lines: number; created: number; erased: number; updated: number }

/**
 * Writes the roles that were changed in the form (a role left as it was is not written) on every
 * line: ONE gesture. A role holding more suppliers than the form shows is refused, nothing written.
 */
export function setSuppliers(services: Services, targets: SupplierTargets, picks: Readonly<Record<string, readonly RolePick[]>>, label: string): Result<SuppliersOutcome> {
  const changed = targets.roles.filter((state) => {
    const mine = (picks[state.role] ?? []).filter((pick) => pick.supplier !== '');
    return state.mixed ? mine.length > 0 : roleKey(mine) !== roleKey(state.picks);
  });
  for (const state of changed) {
    if (state.most > ROLE_ROWS) return refused({ code: 'GUIDE_TOO_MANY_SUPPLIERS', params: { count: state.most, role: state.label, rows: ROLE_ROWS, lines: targets.written.length }, message: `A line has ${state.most} ${state.label} suppliers; the guide shows ${ROLE_ROWS} at most. Nothing was changed.` });
  }
  const total: SuppliersOutcome = { lines: 0, created: 0, erased: 0, updated: 0 };
  if (changed.length === 0) return { ok: true, value: total };
  let failure: Result<SuppliersOutcome> | undefined;
  let wrote = false;
  services.store.group({ label, command: 'guide.suppliers' }, () => {
    for (const state of changed) {
      const mine = (picks[state.role] ?? []).filter((pick) => pick.supplier !== '');
      const done = massRoleSuppliers(services, { lineIds: targets.written, role: state.role, suppliers: mine.map((pick) => ({ supplier: pick.supplier, share: pick.share === '' ? undefined : Number(pick.share) })) });
      if (!done.ok) { failure = refused(done.refusal); return; }
      wrote = wrote || done.value.created + done.value.erased + done.value.updated > 0;
      total.created += done.value.created; total.erased += done.value.erased; total.updated += done.value.updated;
      total.lines = Math.max(total.lines, done.value.lines);
    }
  });
  if (!failure) return { ok: true, value: total };
  // A role refused after another was written: the gesture is taken back whole, nothing is changed.
  if (wrote) services.store.undo();
  return failure;
}
