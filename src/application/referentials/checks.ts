// "Verify configuration": runs the checks of the domain on the workspace,
// words each finding and applies the fixes the user accepts — all of them in
// ONE gesture (generic form of Set_Rules.Relations, R-CFG-35).
import { ok, type GestureInfo, type Result } from '../../domain/model/records';
import { recordTitle } from '../../domain/records/policy';
import { renumbered, verifyConfiguration, type CheckFix, type CheckIssue, type CheckReport } from '../../domain/referentials/checks';
import type { Say } from '../../domain/referentials/paste';
import type { ListEditor } from '../lists/service';
import type { ReferentialServices } from './context';

export function runChecks(services: ReferentialServices): CheckReport {
  const { store, config, lists } = services;
  return verifyConfiguration(store, store.schema(), lists, config.pack().lists.map((list) => list.id));
}

/** The sentence of a finding: what, where, and the record named as the lists name it. */
export function issueText(services: Pick<ReferentialServices, 'store'>, issue: CheckIssue, say: Say): string {
  const def = issue.entity ? services.store.entityDef(issue.entity) : undefined;
  const rec = def && issue.id ? services.store.table(def.key).get(issue.id) : undefined;
  return say(`referentials.check.${issue.code}`, { ...issue.params, record: def && rec ? recordTitle(def, rec, services.store) : '' });
}

export function fixText(fix: CheckFix, say: Say): string {
  return say(`referentials.fix.${fix.kind}`, fix.kind === 'activate' ? { value: fix.value } : {});
}

/** The whole report as text, for the clipboard or a file. */
export function reportText(services: Pick<ReferentialServices, 'store'>, report: CheckReport, say: Say): string {
  if (report.issues.length === 0) return say('referentials.check.clean', { count: report.checked });
  return [say('referentials.check.found', { count: report.issues.length }), ...report.issues.map((issue) => `- ${issueText(services, issue, say)}`)].join('\n');
}

/** Applies the fixes: one history entry, whatever their number. */
export function applyFixes(services: ReferentialServices & { lists: ListEditor }, fixes: readonly CheckFix[], gesture?: GestureInfo): Result<number> {
  const { store, lists } = services;
  const label = gesture ?? { label: 'Fix configuration' };
  return store.group(label, () => {
    const records = fixes.filter((fix) => fix.kind !== 'activate');
    const written = store.tryTx(label, (w) => {
      for (const fix of records) {
        if (fix.kind === 'clear') w.update(fix.entity, fix.id, { [fix.field]: null });
        else if (fix.kind === 'renumber') {
          const def = w.entityDef(fix.entity);
          if (def) for (const row of renumbered(w, def, fix.field)) w.update(fix.entity, row.id, { [fix.field]: row.order });
        }
      }
      return records.length;
    });
    if (!written.ok) return written;
    let count = written.value;
    for (const fix of fixes) {
      if (fix.kind !== 'activate') continue;
      const done = lists.setActive(fix.list, fix.value, true);
      if (!done.ok) return done;
      count += 1;
    }
    return ok(count);
  });
}
