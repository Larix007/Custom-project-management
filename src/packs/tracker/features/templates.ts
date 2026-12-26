// The generation templates in the words of the Tracker (Dom_GuideLevels, Dom_GuideTemplates, Ref_Phases): the exact
// sentences of the original, laid over the generic texts of the engine. Data only.
import type { GuideOptions } from '../../../domain/templates/guide';

/** C-CFG-19: the template proposed to a project that follows none is found by this exact name. */
export const templateGuideFeature: GuideOptions = { proposedName: 'eSync' };

export const templateLabels: Record<string, string> = {
  'templates.guide.duplicate.select': 'Select one Phase Template in the list first.',
  'templates.guide.items.one': '1 activity',
  'templates.guide.items.many': '{count} activities',
  'templates.guide.subItems.one': '1 task',
  'templates.guide.subItems.many': '{count} tasks',
  'templates.guide.preview.noTemplate': '{project} has no Phase Template, and the tracker has no eSync template to propose: choose one with Change templates...',
  'templates.guide.preview.headingProposed': 'What {project} will receive from {template} (proposed: it has no Phase Template yet):',
  'templates.guide.preview.root': 'Project activities: {counts}',
  'templates.guide.preview.noLine': 'No PN Level in this project yet.',
  'templates.guide.preview.common': 'no Substantiation Type: common activities only ({counts})',
  'templates.guide.given': '{project} had no Phase Template: it now follows {template}.',
  'templates.guide.summary.none': '{project}: nothing was missing, no activity was created.',
  'templates.guide.summary.one': '{project}: 1 activity created from {template}.',
  'templates.guide.summary.many': '{project}: {count} activities created from {template}.',
  'templates.guide.unchanged': 'Existing activities were not changed.',
  'templates.guide.all.question.one': 'Create the activities of the only project?',
  'templates.guide.all.question.oneOpen': 'Create the activities of the only open project?',
  'templates.guide.all.question.many': 'Create the activities of all {count} projects?',
  'templates.guide.all.question.manyOpen': 'Create the activities of all {count} open projects?',
  'templates.guide.all.onlyMissing': '- Each project and its open PN Levels get only what they lack from its Phase template. Existing activities are never changed.',
  'templates.guide.all.comesBack': '- An activity you deleted comes back if the Phase template has it.',
  'templates.guide.all.givenFirst': '- A project without a Phase template is given {template} first ({projects} here).',
  'templates.guide.all.leftOut': '- A project without a Phase template is left out: the tracker has no eSync template to give it ({projects} here).',
  'templates.guide.totals.skipped': '{projects} with activities skipped, nothing created',
  'templates.guide.result.given': 'It had no Phase template: it now follows {template}.',
  'templates.guide.result.skipped': 'Some activities were skipped or adjusted: Create for {project} for the details.',
  'templates.guide.assigned': 'Project {project} now follows \'{template}\'. Nothing was created.',
  'templates.guide.noProposal': '{project} has no Phase Template, and the tracker has no eSync template to give it. Choose one with Change templates...',
  'templates.guide.newName': 'New Phase Template',
  'templates.guide.deleteConfirm': 'Delete {count} Phase Template(s) and their activities?\n\nThe activities already created in the projects stay.',
  'templates.guide.title': 'Templates and activities',
  'templates.guide.col.template': 'Phase template',
  'templates.guide.col.checkpoints': 'Milestone template',
  'templates.guide.col.items': 'Activities',
  'templates.guide.field.template': 'Phase template (activities)',
  'templates.guide.field.checkpoints': 'Milestone template (Gates)',
  'templates.guide.assign': 'Assign To Project...',
  'templates.guide.reportTitle': 'Phase Template Applied',
  'templates.guide.open': 'Templates and Activities...',
};
