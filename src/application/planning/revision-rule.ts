// R-DAT-96: the lines of a revision (the amounts a version of the budget
// baseline holds) are rewritten while the version is a draft only; once it is
// in force or superseded they never change, whatever writes: a form, a grid,
// a paste or an import.
import type { StoreRule } from '../../domain/model/rules';
import { msg } from '../../domain/planning/messages';
import { clean, textOf } from '../../domain/util/text';
import { planningOptions, type PlanningServices } from './context';
import { planRefusal } from './plan';

const same = (a: unknown, b: unknown): boolean => (a ?? '') === (b ?? '') || JSON.stringify(a ?? '') === JSON.stringify(b ?? '');

export function revisionLinesRule(services: PlanningServices): StoreRule {
  return {
    name: 'planning.revisionFrozen',
    onWrite(write) {
      const revisions = planningOptions(services).revisions;
      const lines = revisions?.lines;
      if (!revisions || !lines || write.entity !== lines.entity || !write.before || write.gesture.system) return;
      for (const [field, value] of Object.entries(lines.where ?? {})) {
        if (clean(textOf(write.before[field])).toUpperCase() !== clean(textOf(value)).toUpperCase()) return;
      }
      const version = write.reader.table(revisions.entity).get(textOf(write.before[lines.fields.version]));
      if (!version || services.lists.hasRole(revisions.statusList, version[revisions.fields.status], revisions.roles.draft)) return;
      // What the engine stamps by itself (who, when) is not a change of the line.
      const changed = write.def.fields.some((field) => field.options?.['system'] !== true && !field.derived && !same(write.before![field.key], write.after[field.key]));
      if (changed) return planRefusal(services, msg('REV_FROZEN', { version: textOf(version[revisions.fields.version]) }));
    },
  };
}
