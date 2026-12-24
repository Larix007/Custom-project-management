// The 37 tables of the Tracker, in the order of schema/tables.yaml.
import type { EntityDef, LevelDef } from '../../../domain/model/schema';
import { actualCorrection, baselineVersion, budgetEntry, poLine, purchaseOrder } from './budget';
import { activityType, milestone, milestoneTemplate, phaseTemplate, phaseTemplateItem, stage } from './catalogue';
import { employee, part, project, supplier } from './core';
import { eceActivityMap, eceEntry } from './ece';
import { assignment, externalRef, partDemand, quote, referenceType, role, sourcing } from './sourcing';
import {
  currency, logEntry, metaEntry, scheduleBaseline, scheduleBaselineLine, scheduleView, settingEntry, valueList,
} from './system';
import { transition } from './transition';
import { activity, activitySpread, projectEvent, task } from './work';

export const entities: EntityDef[] = [
  project, part, supplier, transition, activity, activityType, budgetEntry, eceEntry, eceActivityMap,
  baselineVersion, purchaseOrder, task, referenceType, externalRef, role, assignment, employee, partDemand,
  sourcing, quote, poLine, valueList, stage, milestoneTemplate, milestone, phaseTemplate, phaseTemplateItem,
  scheduleView, scheduleBaseline, scheduleBaselineLine, currency, activitySpread, actualCorrection, projectEvent,
  settingEntry, metaEntry, logEntry,
];

// Architecture § 4: two levels of containers. An activity belongs to a project
// (a project step) or to a PN Level of that project; tasks are one level deep.
export const levels: LevelDef[] = [
  { key: 'PROJECT', label: 'Project', labelPlural: 'Projects', entity: 'project', workItemField: 'project' },
  {
    key: 'TRANSITION', label: 'PN Level', labelPlural: 'PN Levels', entity: 'transition',
    parent: 'PROJECT', parentField: 'project', workItemField: 'transition',
  },
];
