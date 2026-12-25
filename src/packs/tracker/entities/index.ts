// The 37 tables of the Tracker, in the order of schema/tables.yaml.
import type { FormLayout } from '../../../domain/model/pack';
import type { EntityDef, LevelDef } from '../../../domain/model/schema';
import { activityFormLayout, sourcingFormLayout, taskFormLayout } from '../features/forms';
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

// F-SCH-12, F-SCH-17, F-SCH-31: the frames and the order of the Tracker forms are the delivered layout of the generated form (changed in Configuration > Forms).
const laidOut = (def: EntityDef, formLayout: FormLayout): EntityDef => ({ ...def, options: { ...def.options, formLayout } });

export const entities: EntityDef[] = [
  project, part, supplier, transition, laidOut(activity, activityFormLayout), activityType, budgetEntry, eceEntry, eceActivityMap,
  baselineVersion, purchaseOrder, laidOut(task, taskFormLayout), referenceType, externalRef, role, assignment, employee, partDemand,
  laidOut(sourcing, sourcingFormLayout), quote, poLine, valueList, stage, milestoneTemplate, milestone, phaseTemplate, phaseTemplateItem,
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
