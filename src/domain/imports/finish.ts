// From a plan to what is written and what is said: the choices of the user
// decide which creations and changes are applied; what the store refuses is
// reported with its record, and what depended on it is left out
// (F-IMP-02, F-IMP-03, R-IMP-09, R-IMP-11, C-IMP-04).
import { choicesAllow, describeChange, describeChoices, type ImportChoices } from './diff';
import type { ImportPlan, PlannedChange, PlannedCreation } from './plan';

/** What the choices let an import write, in the order it is written. */
export interface PlannedWrites {
  creations: PlannedCreation[];
  /** The changes of each existing record, by unit: one record is one write. */
  changes: Map<string, PlannedChange[]>;
}

const governed = (creation: PlannedCreation, choices: ImportChoices): boolean => (creation.fillsAs !== undefined ? choices.fill : choices.create);

export function plannedWrites(plan: ImportPlan, choices: ImportChoices): PlannedWrites {
  const skipped = new Set<string>();
  const creations: PlannedCreation[] = [];
  for (const creation of plan.creations) {
    if (!governed(creation, choices) || Object.values(creation.refs).some((unit) => skipped.has(unit))) skipped.add(creation.unit);
    else creations.push(creation);
  }
  const changes = new Map<string, PlannedChange[]>();
  for (const change of plan.changes) {
    if (!choicesAllow(change.kind, choices)) continue;
    changes.set(change.unit, [...(changes.get(change.unit) ?? []), change]);
  }
  return { creations, changes };
}

/** How many creations and changes each choice governs: the counters beside the checkboxes. */
export function choiceCounts(plan: ImportPlan): Record<keyof ImportChoices, number> {
  return {
    create: plan.creations.filter((creation) => creation.fillsAs === undefined).length,
    fill: plan.changes.filter((change) => change.kind === 'fill').length + plan.creations.filter((creation) => creation.fillsAs !== undefined).length,
    replace: plan.changes.filter((change) => change.kind === 'replace').length,
    clear: plan.changes.filter((change) => change.kind === 'clear').length,
  };
}

/**
 * Completes the log of a plan with what was done. `refused` holds the units the store refused, with
 * the reason; without it everything allowed is taken as written (the preview). To be called once per plan.
 */
export function finishPlan(plan: ImportPlan, choices: ImportChoices, refused: ReadonlyMap<string, string> = new Map()): void {
  const { result, profile } = plan;
  const say = result.say;
  const names = { create: say('CHOICE_CREATE'), fill: say('CHOICE_FILL'), replace: say('CHOICE_REPLACE'), clear: say('CHOICE_CLEAR'), ...profile.choiceNames };
  const offered = profile.offered ?? (['create', 'fill', 'replace', 'clear'] as const);
  result.options = describeChoices(choices as unknown as Record<string, boolean>, Object.fromEntries(offered.map((key) => [key, names[key]])), say('CHOICE_NONE'));
  for (const target of profile.targets) {
    const counted = target.fillsAs === undefined && target.held === undefined && target.sameAs === undefined && target.summary !== '';
    if (counted) result.target(target.key, target.labelPlural ?? target.label, target.summary);
  }
  const missing = new Map<string, string>();
  for (const creation of plan.creations) {
    const parent = Object.values(creation.refs).find((unit) => missing.has(unit));
    if (!governed(creation, choices)) {
      missing.set(creation.unit, creation.label);
      // Every record the file would have created is named; what only comes with another record (its lines) is not.
      const comesWith = profile.targets.find((target) => (target.sameAs ?? target.key) === creation.target)?.createWith !== undefined;
      if (creation.fillsAs === undefined && !comesWith) result.addNotCreated(say('NOT_CREATED', { label: creation.label, location: creation.location }));
    } else if (parent !== undefined) {
      missing.set(creation.unit, creation.label);
      if (refused.has(parent)) result.addError(`${creation.location}: ${say('DEPENDS', { label: creation.label, parent: missing.get(parent) })}`);
    } else if (refused.has(creation.unit)) {
      missing.set(creation.unit, creation.label);
      result.addError(`${creation.location}: ${say('CREATE_REFUSED', { label: creation.label, problem: refused.get(creation.unit) })}`);
    } else {
      if (creation.fillsAs !== undefined) result.recordChange('fill', creation.fillsAs, '');
      else if (result.targets.has(creation.target)) result.targets.get(creation.target)!.created += 1;
      for (const field of creation.fills) if (field !== creation.fillsAs) result.recordFill(field, 'write');
    }
  }
  const completed = new Set<string>();
  const warned = new Set<string>();
  for (const change of plan.changes) {
    if (!choicesAllow(change.kind, choices)) {
      if (change.kind !== 'replace') continue;
      result.recordFill(change.fieldLabel, 'different');
      result.addWarning(say('NOT_REPLACED', { location: change.location, label: change.label, field: change.fieldLabel, current: change.before, value: change.after }));
    } else if (refused.has(change.unit)) {
      if (!warned.has(change.unit)) result.addWarning(`${change.location}: ${say('STORE_REFUSED', { label: change.label, problem: refused.get(change.unit) })}`);
      warned.add(change.unit);
    } else {
      result.recordChange(change.kind, change.fieldLabel, describeChange(change.location, change.label, change.fieldLabel, change.before, change.after));
      completed.add(change.unit);
    }
  }
  for (const [unit, touched] of plan.touched) {
    const count = result.targets.get(touched.target);
    if (!count) continue;
    if (completed.has(unit)) count.completed += 1; else count.unchanged += 1;
  }
}
