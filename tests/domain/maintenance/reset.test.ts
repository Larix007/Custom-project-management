// Set_Rules.IsResetSettingKey / IsRestoreSettingKey and the plan of a reset, on a neutral schema.
import { describe, expect, it } from 'vitest';
import { isResetSetting, isRestoreSetting, resetPlan } from '../../../src/domain/maintenance/reset';
import type { EntityDef, SettingDef } from '../../../src/domain/model/schema';

const SCHEMA = [
  { key: 'project', label: 'P', labelPlural: 'P', class: 'work', fields: [] },
  { key: 'task', label: 'T', labelPlural: 'T', fields: [] },
  { key: 'person', label: 'E', labelPlural: 'E', class: 'reference', fields: [] },
  { key: 'stage', label: 'S', labelPlural: 'S', class: 'reference', fields: [] },
  { key: 'meta', label: 'M', labelPlural: 'M', class: 'system', fields: [] },
  { key: '_setting', label: 'K', labelPlural: 'K', fields: [] },
] as unknown as EntityDef[];
const SETTINGS = [
  { key: 'gantt.project', label: 'g', kind: 'text', scope: 'user', forgetOnReset: true },
  { key: 'organisation', label: 'o', kind: 'text', scope: 'workspace' },
] as SettingDef[];

describe('reset of the workspace data (Set_Maintenance, Set_Rules)', () => {
  it('R-APP-52 C-APP-54 a setting is forgotten when the pack marks it, names it or names its prefix, case aside', () => {
    const options = { forgetPrefixes: ['App_Gantt'], forgetKeys: ['App_DocumentRoot'] };
    expect(isResetSetting('gantt.project', SETTINGS)).toBe(true);
    expect(isResetSetting('GANTT.PROJECT', SETTINGS)).toBe(true);
    expect(isResetSetting('organisation', SETTINGS)).toBe(false);
    expect(isResetSetting('app_ganttScope', SETTINGS, options)).toBe(true);
    expect(isResetSetting('app_documentroot', SETTINGS, options)).toBe(true);
    expect(isResetSetting('App_SchemaVersion', SETTINGS, options)).toBe(false);
    expect(isRestoreSetting('app_view', { forgetOnRestore: ['App_View'] })).toBe(true);
    expect(isRestoreSetting('App_Other', { forgetOnRestore: ['App_View'] })).toBe(false);
  });

  it('R-APP-51 C-APP-51 C-APP-53 the work tables are emptied, the reference lists kept; system tables are never touched', () => {
    const plan = resetPlan(SCHEMA, SETTINGS, ['gantt.project', 'organisation'], false);
    expect(plan).toEqual({ emptied: ['project', 'task'], restored: [], forgotten: ['gantt.project'] });
  });

  it('R-APP-51 R-APP-52 C-APP-52 restoring puts the reference lists back to the delivered values and forgets the settings that name them', () => {
    const options = { alsoEmptied: ['person'], forgetOnRestore: ['defaultStage'] };
    expect(resetPlan(SCHEMA, SETTINGS, ['defaultStage', 'gantt.project', 'gantt.project'], true, options))
      .toEqual({ emptied: ['project', 'task', 'person'], restored: ['stage'], forgotten: ['defaultStage', 'gantt.project'] });
    expect(resetPlan(SCHEMA, SETTINGS, ['defaultStage'], false, options).forgotten).toEqual([]);
    expect(resetPlan(SCHEMA, SETTINGS, [], false, { kept: ['task'] }).emptied).toEqual(['project']);
  });
});
