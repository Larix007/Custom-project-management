// The sentences of an application of a template (R-SCH-72, R-SCH-134,
// R-SCH-135; Dom_Phases.ApplicationReport and its notes): templates in the
// reference language of the engine; the interface registers their translations
// and a pack words them its own way (`work.template.*` in its labels).
/** A sentence of the feature, filled: `count` chooses between the forms `_one` and `_other`. */
export type TemplateSay = (key: string, params?: Record<string, unknown>) => string;

export const TEMPLATE_APPLY_TEXTS: Record<string, string> = {
  'work.template.gesture': 'Apply {template}',
  'work.template.applied': "Template '{template}' applied to {target}.",
  'work.template.nothing': 'Nothing was missing: no item or sub-item was created.',
  'work.template.created': '{count} {count|item|items} created, with {subItems} sub-item(s).',
  'work.template.waiting': '{count} {line} {count|item|items} will be created with each new {line}.',
  'work.template.left': 'Existing items are left as they are.',
  'work.template.createdHeading': 'Created:',
  'work.template.skippedHeading': 'Skipped or adjusted:',
  'work.template.more': '... and {count} more.',
  'work.template.unknownType': '{type}: not in the catalogue.',
  'work.template.inactiveType': '{name} ({type}): inactive in the catalogue.',
  'work.template.ownRefused': '{item}: created with the predecessors of its type; those of the template were refused ({reason})',
  'work.template.ownSelf': '{type} cannot be its own predecessor',
  'work.template.ownUnknown': 'predecessor {type} is not a type of the catalogue',
  'work.template.loop': 'they would make a loop: {path}',
  'work.template.loopIn': '{loop}, in {line}',
  'work.template.untyped': '{line}: no {field}, so {count} {count|item|items} of the template reserved to values ({values}) {count|waits|wait} for one. Give the {level} its {field}, then apply the template again.',
  'work.template.reserved': '{count} {line} {count|item is|items are} reserved to values ({values}): each new {line} receives those of its own.',
  'work.template.lineDone': "{line}: {items} items and {subItems} sub-items of the template '{template}'.",
  'work.template.lineWaits': "{count} {count|item|items} of '{template}' {count|waits|wait} for a value of {field}.",
  'work.template.linesDone': "Items of the template of the project added to {count} new lines.",
  'work.template.linesUntyped': 'Items of the template of the project added to the new lines; {count} without {field} received the common items only.',
  'work.template.gone': "the template '{template}' of the project no longer exists; no item was created from it.",
  'work.template.lineProblems': 'The template of the project could not give everything to the new lines:',
};
