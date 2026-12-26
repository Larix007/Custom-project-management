// The workflow of the default pack: approval gates between the phases of a
// project (`features.checkpoints`), the agenda of its tasks
// (`features.agenda`) and projects kept as models
// (`features.projectTemplates`). Data only: the engine reads these names.
import type { AgendaOptions } from '../../domain/agenda/options';
import type { CheckpointOptions } from '../../domain/checkpoints/options';
import type { ViewDef } from '../../domain/model/schema';
import type { ProjectTemplateOptions } from '../../domain/templates/options';

export const CHECKPOINTS_FEATURE: CheckpointOptions = {
  approval: {
    gate: { entity: 'gate', fields: { project: 'project', name: 'name', status: 'status', phase: 'phase', date: 'date', decidedOn: 'decidedOn', decision: 'decision', conditions: 'conditions' } },
    statusList: 'GATE_STATUS',
    criteria: { entity: 'gateCriterion', fields: { gate: 'gate', label: 'label', met: 'met', note: 'note' } },
    approvers: { entity: 'gateApprover', list: 'APPROVAL', fields: { gate: 'gate', person: 'person', role: 'role', decision: 'decision', decidedOn: 'decidedOn', comment: 'comment' } },
    history: { entity: 'gateDecision', fields: { gate: 'gate', decision: 'decision', on: 'decidedOn', by: 'decidedBy', comment: 'comment' } },
    // Each decision writes the status of GATE_STATUS that carries its role.
    decisions: [
      { key: 'approve', role: 'approved', needsAll: true },
      { key: 'conditions', role: 'conditional', needsComment: true },
      { key: 'reject', role: 'rejected', needsComment: true },
      { key: 'defer', role: 'deferred', asksDate: true },
    ],
    phases: { entity: 'phase', statusList: 'PHASE_STATUS', fields: { project: 'project', status: 'status', sort: 'sort' } },
    // A phase cannot start while the gate of an earlier phase is not passed.
    blocking: true,
  },
};

export const AGENDA_FEATURE: AgendaOptions = {
  warningDays: 14,
  weeks: { min: 1, max: 26, default: 4 },
  weeksSetting: 'agendaWeeks',
  editComments: true,
  mine: { fields: ['assignee'] },
  scheduleView: 'tasks',
};

export const PROJECT_TEMPLATES_FEATURE: ProjectTemplateOptions = {
  entity: 'projectTemplate',
  fields: { name: 'name', description: 'description', content: 'content' },
  project: { entity: 'project', start: 'start', end: 'end', copy: ['description', 'budget'], naming: ['name', 'code'] },
  // What a model carries, parents first: the field that links each record to the project, its dates (kept relative
  // to the start of the project), its references to other records of the model, and the fields set back to their default.
  parts: [
    { entity: 'phase', project: 'project', dates: ['start', 'end'], refs: [], reset: ['status'] },
    { entity: 'workItem', project: 'project', dates: ['start', 'due'], refs: ['parent', 'phase', 'predecessors'], reset: ['status', 'progress', 'completedOn', 'followUp', 'assignee'] },
    { entity: 'gate', project: 'project', dates: ['date'], refs: ['phase'], reset: ['status', 'decidedOn', 'decision', 'conditions'] },
    { entity: 'gateCriterion', parent: { field: 'gate', entity: 'gate' }, dates: [], refs: ['gate'], reset: ['met', 'note'] },
  ],
  // The phase templates, one after the other from the date given, each as long as its usual duration.
  steps: {
    entity: 'phaseTemplate', fields: { name: 'name', duration: 'duration', notes: 'description' },
    target: { entity: 'phase', fields: { project: 'project', name: 'name', start: 'start', end: 'end', notes: 'notes', sort: 'sort' } },
  },
};

export const WORKFLOW_VIEWS: ViewDef[] = [
  { id: 'lifecycle', label: 'Phases et gates', kind: 'gates', scope: 'project', entity: 'gate', order: 4 },
  { id: 'agenda', label: 'Agenda', kind: 'agenda', scope: 'project', entity: 'workItem', order: 5 },
];
