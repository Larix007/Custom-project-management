// The sentences of a change of level of a type (R-SCH-53..58; Dom_LevelConvert,
// Dom_LevelPast, Dom_LevelChange): the question, project by project, what else
// it entails, the report, the lines of the log. Templates in the reference
// language of the engine; the interface registers their translations and a pack
// words them its own way (`work.level.*` in its labels).
import { fillTemplate } from '../util/text';

/** A sentence of the change of level, filled. */
export type LevelSay = (key: string, params?: Record<string, unknown>) => string;

export const LEVEL_TEXTS: Record<string, string> = {
  // Where the items are, and what they are called.
  'work.level.at': 'the {level} line',
  'work.level.ats': 'the {level} lines',
  'work.level.lines': '{level} lines',
  'work.level.on': 'the {level} line',
  'work.level.line': '{level} {line}',
  'work.level.one': 'the {level} item',
  'work.level.many': 'the {level} items',
  'work.level.noRoot': '(no {level})',
  'work.level.cost': ', amount {amount}',
  'work.level.noDate': 'no date',

  // The question.
  'work.level.ask.change': "Change the level of '{type}' from {from} to {to}. {count} item(s) of this type are on {where}, in {projects} {root}(s): there, they would belong nowhere.",
  'work.level.ask.left': "{count} item(s) of '{type}' are still on {where}, in {projects} {root}(s), while the type is a {to} step: the views do not show them.",
  'work.level.ask.none': "Change the level of '{type}' from {from} to {to}? No item of this type exists on {where}.",
  'work.level.ask.yesNo': 'Yes: save the type. No: nothing changes.',
  'work.level.ask.list': 'What Convert does, {root} by {root}',
  'work.level.ask.choice': 'What to do with them',
  'work.level.plan.merge': '{project}: {count} item(s){parts}{cost} -> {outcome}{taking}{past}.',
  'work.level.plan.new': 'one item on {at}',
  'work.level.plan.existing': 'added to the item already there',
  'work.level.plan.taking': ', taking {taken}',
  'work.level.plan.mergeRefused': '{project}: {count} item(s){parts}{cost} -> NOT converted: {refusal}.',
  'work.level.plan.split': '{project}: {one}{cost} -> one item on each of its {count} open {to}(s){share}{past}{tasks}.',
  'work.level.plan.share': ', {taken} in {count} equal part(s)',
  'work.level.plan.tasks': '; its {count} sub-item(s) go to {line}',
  'work.level.plan.splitRefused': '{project}: {one}{cost} -> NOT converted: {refusal}.',
  'work.level.taken': 'its amounts',

  // What else the question tells.
  'work.level.fact.tasks': 'Delete takes their {count} sub-item(s) along.',
  'work.level.fact.attached': 'With Delete, their {attached} stay in the workspace, hidden with them.',
  'work.level.fact.attachedOne': '{count} {label}',
  'work.level.fact.and': '{first} and {last}',
  'work.level.fact.budget': 'Deleting them also takes their amounts out of the totals. To keep them, choose Convert: the past stays on the old items.',
  'work.level.fact.budgetOne': 'Deleting it also takes its amounts out of the totals. To keep them, choose Convert: the past stays on the old items.',
  'work.level.fact.milestones': 'The milestone(s) {names} cite this type on its old level: they will read it missing, or done where Convert keeps an old item with its past.',
  'work.level.fact.milestonesNone': 'The milestone(s) {names} cite this type on {where}: they will read it missing.',
  'work.level.fact.reserved': '{count} template element(s) reserve this type to values: an upper-level step ignores them.',
  'work.level.fact.links': '{count} item(s) name this type among their own predecessors: they keep it.',
  'work.level.foot.merge': 'Convert (recommended): {root} by {root}, its {from} items become ONE item of {at}: the earliest start, the latest dates, the most pressing status, the comments line by line, the sub-items moved to it, and their amounts added up.',
  'work.level.foot.split': 'Convert (recommended): {root} by {root}, its item is copied on each open {to} (dates, status, comments, lead time, predecessors), its amounts shared out in equal parts to the cent; its sub-items go to the first {to}.',
  'work.level.foot.past': 'The past stays on the old items: one with recorded amounts, or a forecast in past months, keeps them and is closed at the end of last month; the others are deleted. The totals stay the same. {baseline} A line marked NOT converted keeps its items as they are and says what to fix.',
  'work.level.foot.delete': 'Delete: the items on the old level are deleted, with their sub-items (they can be restored once the level is set back).',
  'work.level.foot.leave': 'Leave them as they are: the type is saved, they stay.',
  'work.level.foot.undo': 'Cancel: nothing is saved. One Undo takes the whole change back; the report says, {root} by {root}, what was done.',

  // The notes written in the comments of the items (in the language of the pack).
  'work.level.note.created': 'created in place of {count} {from} item(s)',
  'work.level.note.restored': 'restored (deleted by an earlier change of level); {count} {from} item(s) added to it',
  'work.level.note.existing': '{count} {from} item(s) added to it',
  'work.level.note.moved': '; its amount {amount} moved there',

  'work.level.note.aligned': 'its {changes} (those of the amounts of {many}).',
  'work.level.note.allCancelled': 'all its {from} items were {cancelled}.',

  // Why a project is not converted.
  'work.level.no.root': 'these items have no {root}. Give them one first',
  'work.level.no.upperHeld': 'an item of this type deleted by hand holds the place on {at}. Restore it once the type is a {to} step, then change the level again',
  'work.level.no.sum': 'their amounts cannot be added up: they do not share the same values. Give them the same values first',
  'work.level.no.cancelled': 'the item of this type already there is {cancelled} and carries an amount of its own. Set it to 0 or reopen it once the type is a {to} step, then change the level again',
  'work.level.no.several': '{count} items of this type are on {at}. Delete the extra ones first',
  'work.level.no.openLine': 'it has no open {to} (living, not closed): its item stays as it is. Add a {to}, then change the level again; or delete the item',
  'work.level.no.manual': 'its item has a manual spread. Choose another spread mode for it first',
  'work.level.no.lowerHeld': 'an item of this type deleted by hand holds the place on {line}. Restore it once the type is a {to} step, then change the level again',
  'work.level.no.conflict': 'the item of this type already on {line} cannot take a part: it is {cancelled} (or its source is), it has a manual spread, or other values than its source. Align it once the type is a {to} step, then change the level again',
  'work.level.no.totals': 'the totals of the type did not agree once converted ({before} before, {after} after): nothing was changed for this {root}, for safety',

  // The report.
  'work.level.done.head': "'{type}' is a {to} step. {converted} {root}(s) converted, {refused} not converted. {baseline}",
  'work.level.done.none': "'{type}' is a {to} step.",
  'work.level.done.merge': '{project}: {made} from {count} {from} item(s){parts}: {status}, {start} to {end}{takes}{checked}{tasks}. {fate}.',
  'work.level.done.created': 'one item created',
  'work.level.done.restored': 'the item deleted by an earlier change of level restored and completed',
  'work.level.done.existing': 'the item already there completed',
  'work.level.done.takes': '; it takes their {taken}',
  'work.level.done.checked': '; totals of the type, the same before and after: {totals}',
  'work.level.done.moved': '; {count} sub-item(s) moved to it',
  'work.level.done.fate': '{many}: {fate}{closed}',
  'work.level.done.closed': ' (closed at the end of last month unless already closed, their recorded amounts with them)',
  'work.level.done.split': '{project}: {one} copied on {count} open {to}(s) ({created} created{existing}{restoredCount}){shared}{checked}{tasks}. {fate}.',
  'work.level.done.took': ', {count} already there took their part',
  'work.level.done.back': ', {count} deleted by an earlier change of level restored to take it',
  'work.level.done.shared': '; {taken} shared out: {amount} each',
  'work.level.done.last': ', {amount} on the last one',
  'work.level.done.movedFirst': '; its {count} sub-item(s) moved to {line}',
  'work.level.done.keeps': 'The {from} item keeps its past, closed (at the end of last month unless already closed, its recorded amounts with it)',
  'work.level.done.gone': 'The {from} item is deleted',
  'work.level.done.refused': '{project}: NOT converted, {refusal}. Its {count} item(s) stay as they are on {where}: the views do not show them now, their amounts still count.',

  // The log.
  'work.level.log.deleted': "Type '{type}' moved from {from} to {to}: {count} item(s) on {where} deleted (Restore Deleted brings them back){projects}.",
  'work.level.log.leftDeleted': "Type '{type}' stays a {to} step: {count} item(s) left on {where} deleted (Restore Deleted brings them back){projects}.",
  'work.level.log.byProject': '; by project: {list}',
  'work.level.log.changed': "Type '{type}' moved from {from} to {to}.",

  // The data update that moves types to another level.
  'work.level.update.inactive': "Type '{type}' kept (inactive)",
  'work.level.update.reserved': "Type '{type}' kept on {where} ({count} template element(s) reserve it to values)",
  'work.level.update.done': "Type '{type}' made a {to} step ({converted} item(s) converted, {created} created)",
  'work.level.update.warning': 'WARNING {text}',
  'work.level.update.closing': 'Milestone {name} now closes with {type}',

  // The cut of the past (Dom_LevelPast), worded by the feature that keeps amounts on the items.
  'work.level.past.taken': 'forecast {amount} from {month}',
  'work.level.past.merge': '{count} of them keep(s) the past, closed on {where} ({done} at the end of last month unless already closed): actual {actual}, baseline shown {baseline}, forecast of the past months {past}',
  'work.level.past.split': 'it keeps its past, closed on {where} ({done} at the end of last month unless already closed): actual {actual}, baseline shown {baseline}, forecast of the past months {past}',
  'work.level.past.deleted': '{count} deleted the same day',
  'work.level.past.closed': '{count} closed with the past',
  'work.level.past.baseline': 'The baseline is not changed: take a baseline revision to bring the new {items} in.',
  'work.level.past.totals': 'forecast {forecast}, actual {actual}, baseline {baseline}',
  'work.level.past.keptCancelled': 'the {item} of this type on {place} was kept {cancelled} by an earlier change of level, with its actual and baseline: a {cancelled} {item} takes no forecast',
  'work.level.past.ownPast': 'the {item} of this type on {place} already has a forecast of {amount} in the months before {month}: a part added to it would be spread over its window and change those months, while the past must stay as it is',
  'work.level.past.textLead': 'the {item} of this type on {place} has a lead time that is a text ({lead}): its window cannot be cut at {month}, while the past must stay as it is. Type its lead time in days in its {item} form, then open the type again in {types} and Save: the conversion is offered again for what is left on the other level',
};

export const englishLevelSay: LevelSay = (key, params = {}) => fillTemplate(LEVEL_TEXTS[key] ?? key, params);
