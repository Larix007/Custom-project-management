// The structured editor of the options (architecture § 8 bis D, "maximum
// configuration"): each feature declares its options, what the packs deliver
// suits what is declared, and a wrong value is refused in words a user reads.
import { describe, expect, it } from 'vitest';
import {
  blankLike, declaredSpec, inferredSpec, optionProblem, optionProblems, specOf, withOptionDefaults, type FeatureOptions, type OptionWorld,
} from '../../../src/domain/config/option-schema';
import { applyOptionText, changeOptionList, optionValueProblem, type OptionEditContext } from '../../../src/domain/config/option-edit';
import { optionRows, setOptionNode } from '../../../src/domain/config/options';
import { applyOverrides } from '../../../src/domain/config/effective-pack';
import type { ConfigPack, WorkspaceOverrides } from '../../../src/domain/model/pack';
import { AGENDA_OPTION_SCHEMA } from '../../../src/domain/agenda/option-schema';
import { BUDGET_OPTION_SCHEMA } from '../../../src/domain/budget/option-schema';
import { CHECKPOINT_OPTION_SCHEMA } from '../../../src/domain/checkpoints/option-schema';
import { GANTT_OPTION_SCHEMA } from '../../../src/domain/gantt/option-schema';
import { GUIDE_OPTION_SCHEMA } from '../../../src/domain/guide/option-schema';
import { IMPORT_OPTION_SCHEMA } from '../../../src/domain/imports/option-schema';
import { MATRIX_OPTION_SCHEMA } from '../../../src/domain/matrix/option-schema';
import { OUTLINE_OPTION_SCHEMA } from '../../../src/domain/outline/option-schema';
import { PLANNING_OPTION_SCHEMA } from '../../../src/domain/planning/option-schema';
import { VARIANCE_OPTION_SCHEMA } from '../../../src/domain/variance/option-schema';
import { WORK_OPTION_SCHEMA } from '../../../src/domain/work/option-schema';
import { GENERIC_PACK as genericPack } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';

const SCHEMAS: Record<string, FeatureOptions> = {
  agenda: AGENDA_OPTION_SCHEMA, budget: BUDGET_OPTION_SCHEMA, checkpoints: CHECKPOINT_OPTION_SCHEMA, gantt: GANTT_OPTION_SCHEMA, guide: GUIDE_OPTION_SCHEMA,
  imports: IMPORT_OPTION_SCHEMA, matrix: MATRIX_OPTION_SCHEMA, outline: OUTLINE_OPTION_SCHEMA, planning: PLANNING_OPTION_SCHEMA, variance: VARIANCE_OPTION_SCHEMA, work: WORK_OPTION_SCHEMA,
};
const PACKS: Record<string, ConfigPack> = { generic: genericPack, tracker: trackerPack };

const worldOf = (pack: ConfigPack): OptionWorld => {
  const effective = applyOverrides(pack);
  return { entities: effective.entities.map((def) => def.key), lists: effective.lists.map((list) => list.id), settings: effective.settings.map((setting) => setting.key), views: effective.views.map((view) => view.id) };
};
const WORLD: OptionWorld = { entities: ['task'], lists: ['STATUS'], settings: ['soon'], views: ['tasks'] };

describe('option schemas (§ 8 bis D: a structured editor for every option of the packs)', () => {
  it('finds the spec a feature declares, by exact path or by pattern, else reads the shape of the value', () => {
    expect(declaredSpec(VARIANCE_OPTION_SCHEMA.specs, ['alerts', 'percent'])).toMatchObject({ type: 'number', min: 0, max: 100 });
    expect(declaredSpec(VARIANCE_OPTION_SCHEMA.specs, ['measures', 'earned.cpi', 'bad'])?.type).toBe('choice');
    expect(declaredSpec(MATRIX_OPTION_SCHEMA.specs, ['modes', 2, 'priority'])?.type).toBe('number');
    expect(declaredSpec(MATRIX_OPTION_SCHEMA.specs, ['modes', 2, 'unknown'])).toBeUndefined();
    expect(inferredSpec(['looks', 'late', 'background'], '#FFCDCE').type).toBe('color');
    expect(inferredSpec(['ledger', 'entity'], 'budgetEntry')).toMatchObject({ type: 'entity', advanced: true });
    expect(inferredSpec(['orders', 'statusList'], 'PO_STATUS')).toMatchObject({ type: 'list', advanced: true });
    expect(inferredSpec(['controls', 0, 'list'], 'project')).toMatchObject({ type: 'name', advanced: true });
    expect(inferredSpec(['periods', 'closedThroughSetting'], 'x')).toMatchObject({ type: 'text', advanced: true });
    expect(inferredSpec(['ledger', 'fields', 'month'], 'periodMonth')).toMatchObject({ type: 'text', advanced: true });
    expect(inferredSpec(['soonDays'], 7)).toMatchObject({ type: 'number', label: { en: 'Soon days' } });
    expect(specOf(undefined, ['modes'], ['a']).type).toBe('items');
  });

  it('refuses a wrong value in words a user reads: bounds, whole numbers, choices, colours, names of the pack, lists', () => {
    const percent = VARIANCE_OPTION_SCHEMA.specs['alerts.percent']!;
    expect(optionProblem(percent, 15, WORLD, 'Alert threshold (%)')).toBeNull();
    expect(optionProblem(percent, 150, WORLD, 'Alert threshold (%)')).toMatchObject({ code: 'OPTION_MAX', message: 'Alert threshold (%): 150 is above 100, the highest value allowed.' });
    expect(optionProblem(percent, -1, WORLD, 'x')?.code).toBe('OPTION_MIN');
    expect(optionProblem(percent, 'ten', WORLD, 'x')?.code).toBe('OPTION_NUMBER');
    expect(optionProblem(PLANNING_OPTION_SCHEMA.specs.maxPasses!, 2.5, WORLD, 'x')?.code).toBe('OPTION_INTEGER');
    expect(optionProblem(GANTT_OPTION_SCHEMA.specs.defaultScale!, 'decade', WORLD, 'Scale')).toMatchObject({ code: 'OPTION_CHOICE', message: "Scale: 'decade' is not one of day, week, month, quarter, year." });
    expect(optionProblem({ type: 'color', label: { en: 'c', fr: 'c' } }, 'red', WORLD, 'c')?.code).toBe('OPTION_COLOR');
    expect(optionProblem({ type: 'entity', label: { en: 'e', fr: 'e' } }, 'ghost', WORLD, 'Entity')).toMatchObject({ code: 'OPTION_UNKNOWN', message: "Entity: 'ghost' is not a known entity." });
    expect(optionProblem({ type: 'list', label: { en: 'l', fr: 'l' } }, 'status', WORLD, 'l')).toBeNull();
    expect(optionProblem(OUTLINE_OPTION_SCHEMA.specs['wbs.styles']!, [], WORLD, 'Numbering scheme')?.code).toBe('OPTION_MIN_ITEMS');
    expect(optionProblem(VARIANCE_OPTION_SCHEMA.specs.sections!, ['lines', 'lines'], WORLD, 'Sections')?.code).toBe('OPTION_TWICE');
    expect(optionProblem({ type: 'text', required: true, label: { en: 't', fr: 't' } }, ' ', WORLD, 't')?.code).toBe('OPTION_REQUIRED');
    expect(optionProblem({ type: 'bool', label: { en: 'b', fr: 'b' } }, 'yes', WORLD, 'b')?.code).toBe('OPTION_TYPE');
  });

  it('says every declared option in both languages, with sound bounds and choices', () => {
    for (const [feature, declared] of Object.entries(SCHEMAS)) {
      for (const [path, spec] of Object.entries(declared.specs)) {
        const where = `${feature}.${path}`;
        expect(spec.label.en.trim().length, where).toBeGreaterThan(0);
        expect(spec.label.fr.trim().length, where).toBeGreaterThan(0);
        if (spec.help) expect(spec.help.fr.trim().length > 0 && spec.help.en.trim().length > 0, where).toBe(true);
        if (spec.min !== undefined && spec.max !== undefined) expect(spec.min, where).toBeLessThanOrEqual(spec.max);
        if (spec.type === 'choice') expect(spec.choices?.length ?? 0, where).toBeGreaterThan(1);
        for (const choice of spec.choices ?? []) if (choice.label) expect(choice.label.fr.length > 0 && choice.label.en.length > 0, where).toBe(true);
      }
    }
  });

  it('suits what the two packs deliver: no delivered option is refused by its schema, and every declared option exists in a pack or has an engine default', () => {
    const met = new Set<string>();
    for (const [name, pack] of Object.entries(PACKS)) {
      const world = worldOf(pack);
      for (const [feature, value] of Object.entries(pack.features)) {
        const declared = SCHEMAS[feature];
        const whole = withOptionDefaults(value, declared);
        expect(optionProblems(declared?.specs, whole, world).map((problem) => `${name}.${feature}: ${problem.message}`)).toEqual([]);
        // Which declared paths are met by a value of this pack.
        const walk = (node: unknown, steps: (string | number)[]): void => {
          for (const pattern of Object.keys(declared?.specs ?? {})) if (declaredSpec({ [pattern]: declared!.specs[pattern]! }, steps)) met.add(`${feature}.${pattern}`);
          if (Array.isArray(node)) node.forEach((item, index) => walk(item, [...steps, index]));
          else if (typeof node === 'object' && node !== null) for (const [key, child] of Object.entries(node)) walk(child, [...steps, key]);
        };
        walk(whole, []);
      }
    }
    // Options the engine reads with a default of its own, which neither pack writes: declared so that they can be set.
    const engineOnly = ['outline.wbs.separator', 'work.levelChange.noteOverflow', 'planning.calendar.holidays'];
    const unmet = Object.entries(SCHEMAS).flatMap(([feature, declared]) => Object.keys(declared.specs).map((path) => `${feature}.${path}`)).filter((path) => !met.has(path) && !engineOnly.includes(path));
    expect(unmet).toEqual([]);
  });

  it('gives every option of both packs a structured line: a value, a list or an item — nothing is left to free text', () => {
    for (const pack of Object.values(PACKS)) {
      for (const feature of Object.keys(pack.features)) {
        const rows = optionRows(pack.features, pack.features, feature);
        for (const row of rows) {
          if (row.kind !== 'value') continue;
          const steps = row.entry.path.slice(1);
          expect(['bool', 'number', 'text', 'choice', 'color', 'entity', 'list', 'setting', 'view', 'name']).toContain(specOf(SCHEMAS[feature]?.specs, steps, row.entry.value).type);
        }
      }
    }
    const rows = optionRows(trackerPack.features, trackerPack.features, 'planning');
    expect(rows.find((row) => row.kind === 'list' && row.name === 'modes')).toMatchObject({ count: 3 });
    expect(rows.find((row) => row.kind === 'value' && row.entry.name === 'modes › 2')).toMatchObject({ entry: { item: { index: 1, count: 3 } } });
  });

  it('offers the engine defaults a pack leaves out (the formats and unfavourable sides of the measures) and writes a whole list as one change', () => {
    const variance = withOptionDefaults(genericPack.features.variance, VARIANCE_OPTION_SCHEMA) as { measures: Record<string, { bad: string }> };
    expect(variance.measures['earned.cpi']).toEqual({ format: 'index', bad: 'below1' });
    const features = { ...genericPack.features, variance };
    const draft: WorkspaceOverrides = {};
    expect(setOptionNode(draft, features, features, ['variance', 'measures', 'earned.cpi', 'bad'], 'never')).toBeNull();
    expect((draft.features!.variance!.measures as Record<string, { bad: string }>)['earned.cpi']!.bad).toBe('never');
    expect((draft.features!.variance!.measures as Record<string, { bad: string }>)['earned.spi']!.bad).toBe('below1');
    // A list: an item added, the whole list is the change; back to the delivered list, the override leaves.
    const modes = [...(trackerPack.features.planning as { modes: string[] }).modes];
    const lists: WorkspaceOverrides = {};
    expect(setOptionNode(lists, trackerPack.features, trackerPack.features, ['planning', 'modes'], [...modes, 'forward'])).toBeNull();
    expect(lists.features!.planning!.modes).toEqual([...modes, 'forward']);
    expect(setOptionNode(lists, trackerPack.features, applyOverrides(trackerPack, lists).features, ['planning', 'modes'], modes)).toBeNull();
    expect(lists.features).toBeUndefined();
    expect(setOptionNode(lists, trackerPack.features, trackerPack.features, ['planning', 'nothing'], 1)?.code).toBe('CONFIG_UNKNOWN_OPTION');
    expect(blankLike({ name: 'x', days: 3, on: true, more: [1] })).toEqual({ name: '', days: 0, on: false, more: [] });
    expect(blankLike('x', GANTT_OPTION_SCHEMA.specs.defaultScale)).toBe('day');
  });
});

describe('the gestures of the option editor (§ 8 bis D: lists of items, checked values, the advanced text fallback)', () => {
  const context = (overrides: WorkspaceOverrides = {}): OptionEditContext => ({
    delivered: trackerPack.features, effective: applyOverrides(trackerPack, overrides).features, declared: undefined, world: worldOf(trackerPack),
  });
  const planning = (overrides: WorkspaceOverrides): OptionEditContext => ({ ...context(overrides), declared: PLANNING_OPTION_SCHEMA });

  it('checks a value against what the feature declares before it is written', () => {
    expect(optionValueProblem({ ...context(), declared: VARIANCE_OPTION_SCHEMA }, ['variance', 'alerts', 'percent'], 250)?.code).toBe('OPTION_MAX');
    expect(optionValueProblem({ ...context(), declared: VARIANCE_OPTION_SCHEMA }, ['variance', 'alerts', 'percent'], 25)).toBeNull();
    expect(optionValueProblem({ ...context(), declared: BUDGET_OPTION_SCHEMA, name: () => 'List of the scenarios' }, ['budget', 'scenarios', 'list'], 'GHOST')).toMatchObject({ code: 'OPTION_UNKNOWN', message: "List of the scenarios: 'GHOST' is not a known list." });
    expect(optionValueProblem(context(), ['budget', 'ledger', 'entity'], 'ghost')?.code).toBe('OPTION_UNKNOWN');
  });

  it('adds, moves and removes the items of a list within its declared bounds', () => {
    const draft: WorkspaceOverrides = {};
    expect(changeOptionList(draft, planning(draft), ['planning', 'modes'], { op: 'move', index: 0, delta: 1 })).toBeNull();
    expect(draft.features!.planning!.modes).toEqual(['first', 'selected', 'last']);
    expect(changeOptionList(draft, planning(draft), ['planning', 'modes'], { op: 'remove', index: 2 })).toBeNull();
    expect(draft.features!.planning!.modes).toEqual(['first', 'selected']);
    expect(changeOptionList(draft, planning(draft), ['planning', 'modes'], { op: 'add' })).toMatchObject({ code: 'OPTION_TWICE' });
    expect(changeOptionList(draft, planning(draft), ['planning', 'modes'], { op: 'remove', index: 0 })).toBeNull();
    expect(changeOptionList(draft, planning(draft), ['planning', 'modes'], { op: 'remove', index: 0 })).toMatchObject({ code: 'OPTION_MIN_ITEMS', message: 'modes: at least 1 item(s).' });
    // An item of several values is added blank, with the shape of the others.
    const items: WorkspaceOverrides = {};
    const matrix: OptionEditContext = { ...context(items), declared: MATRIX_OPTION_SCHEMA };
    expect(changeOptionList(items, matrix, ['matrix', 'families'], { op: 'add' })).toBeNull();
    const families = items.features!.matrix!.families as Record<string, unknown>[];
    expect(Object.keys(families.at(-1)!)).toEqual(Object.keys(families[0]!));
    expect(changeOptionList(items, matrix, ['matrix', 'nothing'], { op: 'add' })?.code).toBe('CONFIG_UNKNOWN_OPTION');
  });

  it('takes a whole option as text only when it reads, keeps its shape and passes the same checks', () => {
    const draft: WorkspaceOverrides = {};
    const variance = (): OptionEditContext => ({ ...context(draft), declared: VARIANCE_OPTION_SCHEMA });
    expect(applyOptionText(draft, variance(), ['variance', 'alerts'], '{ "amount": ')).toMatchObject({ code: 'OPTION_JSON' });
    expect(applyOptionText(draft, variance(), ['variance', 'alerts'], '[1, 2]')).toMatchObject({ code: 'OPTION_TYPE' });
    expect(applyOptionText(draft, variance(), ['variance', 'alerts'], JSON.stringify({ amount: 5, percent: 400 }))).toMatchObject({ code: 'OPTION_MAX' });
    const alerts = { ...(trackerPack.features.variance as { alerts: Record<string, unknown> }).alerts, percent: 40 };
    expect(applyOptionText(draft, variance(), ['variance', 'alerts'], JSON.stringify(alerts))).toBeNull();
    expect((draft.features!.variance!.alerts as { percent: number }).percent).toBe(40);
  });
});
