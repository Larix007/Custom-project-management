// The materialised copy of the computed scenario (R-BUD-39, R-DAT-71..74):
// one stored row per item and month, plus one without month for what is not
// dated, marked "derived" — for an export or another tool. The budget never
// reads them back. Rows are updated in place, the missing ones added, the
// others removed; anything of another provenance is spared.
import { scenarioValue } from '../../domain/budget/options';
import type { Rec } from '../../domain/model/records';
import { textOf } from '../../domain/util/text';
import { budgetContext, type BudgetServices } from './context';
import { forecastThrough } from './forecast';
import { isDerivedRec } from './ledger';

export interface CopyReport {
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
}

/** Brings the derived rows of the given projects (all by default) to what the computed scenario says now, in one gesture. */
export function materializeForecast(services: BudgetServices, label: string, projects?: readonly string[]): CopyReport {
  const report: CopyReport = { added: 0, updated: 0, removed: 0, unchanged: 0 };
  const ctx = budgetContext(services);
  const root = ctx?.work?.levels[0];
  if (!ctx || !root) return report;
  const { ledger } = ctx.options;
  const derived = ledger.sourceList && ledger.sourceRoles ? ctx.lists.withRole(ledger.sourceList, ledger.sourceRoles.derived)[0]?.value : undefined;
  const scenario = scenarioValue(ctx.lists, ctx.options.scenarios, 'computed');
  const itemDimension = ledger.dimensions.find((dimension) => dimension.kind === 'item');
  const sourceField = ledger.fields.source;
  if (derived === undefined || scenario === undefined || !sourceField || !itemDimension) return report;
  const ids = projects ?? ctx.reader.table(root.entity).all().map((rec) => rec.id);
  services.store.tx({ label, command: 'budget.materialize', system: true }, (w) => {
    const live = budgetContext(services, w)!;
    const key = (item: unknown, month: unknown): string => `${textOf(item)}|${textOf(month)}`;
    for (const project of ids) {
      const stored = new Map<string, Rec>();
      const extra: Rec[] = [];
      for (const rec of w.table(ledger.entity).find(ledger.fields.project, project)) {
        if (!isDerivedRec(live, rec)) continue;
        const own = key(rec[itemDimension.field], rec[ledger.fields.month]);
        if (stored.has(own) || textOf(rec[itemDimension.field]) === '') extra.push(rec); else stored.set(own, rec);
      }
      for (const entry of forecastThrough(live, project).entries) {
        if (entry.amount === 0) continue;
        const values: Record<string, unknown> = { [ledger.fields.project]: project, [ledger.fields.scenario]: scenario, [ledger.fields.month]: entry.month, [ledger.fields.amount]: entry.amount, [sourceField]: derived };
        for (const dimension of ledger.dimensions) values[dimension.field] = entry.dims[dimension.key] === '' ? null : entry.dims[dimension.key];
        const own = key(entry.dims[itemDimension.key], entry.month);
        const held = stored.get(own) ?? extra.pop();
        stored.delete(own);
        if (!held) { w.insert(ledger.entity, values); report.added += 1; continue; }
        const patch = Object.fromEntries(Object.entries(values).filter(([field, value]) => (held[field] ?? null) !== (value ?? null)));
        if (Object.keys(patch).length === 0) report.unchanged += 1;
        else { w.update(ledger.entity, held.id, patch); report.updated += 1; }
      }
      for (const rec of [...stored.values(), ...extra]) { w.remove(ledger.entity, rec.id); report.removed += 1; }
    }
  });
  return report;
}
