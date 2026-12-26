// What the Tracker says of its Agenda (`features.agenda`): near within 14
// days (C-PLN-58), 1 to 26 weeks shown, 4 by default, kept per user in
// AgendaWeeks (C-PLN-56, C-PLN-57, C-DAT-45); "my items" are those of the projects and PN Levels a
// person is assigned to. The labels are the exact wording of Dom_Agenda.
import type { AgendaOptions } from '../../../domain/agenda/options';

export const agendaFeature: AgendaOptions = {
  warningDays: 14,
  weeks: { min: 1, max: 26, default: 4 },
  weeksSetting: 'Tracker_AgendaWeeks',
  editComments: true,
  commentFields: { item: 'comments', sub: 'comments' },
  mine: { assignments: true },
  scheduleView: 'pnSchedule',
};

export const agendaLabels: Record<string, string> = {
  'agenda.flag.noSub': 'No task',
  'agenda.flag.noLead': 'Lead time missing',
  'agenda.flag.noDate': 'No date',
  'agenda.flag.postponed': 'Postponed',
  'agenda.flag.postponedPastDue': 'Postponed past due',
  'agenda.blocked': '[BLOCKED] {label}',
  'agenda.band.overdue': '-- Overdue --',
  'agenda.band.week': '-- Week of {date} --',
  'agenda.empty': 'Nothing overdue, and nothing due in the window.',
  'agenda.info.generated': 'Generated {at}',
  'agenda.info.nothingLate': 'nothing late',
  'agenda.info.late': '{count} activities late, of which {blocked} blocked',
  'agenda.info.window': 'everything overdue, plus the next {days} days',
  'agenda.info.shown': '{count} activities shown',
  'agenda.info.undated': '{count} without a date, to be dated in the Schedule',
  'agenda.info.noSubItems': 'task module not installed',
  'agenda.warn.past': 'This date has already passed: the item stays in the overdue block, ranked on {date}, and its forecast date may need revising.\n\nRecord it anyway?',
  'agenda.warn.late': 'This date falls after the deadline of {date}: the item will be late, and the delay may need reporting to the people concerned.\n\nPostpone anyway?',
  'agenda.weeksProblem': 'Type a whole number of weeks between {min} and {max}.',
  'agenda.weeksLine': 'Weeks shown: {weeks}',
  'agenda.weeks': 'Weeks shown ({min} to {max}; empty = {default})',
  'agenda.weeksHelp': 'The Agenda shows everything overdue, then this many weeks ahead.',
  'agenda.col.label': 'Activity',
  'agenda.col.due': 'Due date',
  'agenda.col.startBy': 'Start by',
  'agenda.col.next': 'Next action',
  'agenda.col.status': 'Status',
  'agenda.col.flag': 'Flag',
  'agenda.col.comments': 'Comments',
  'agenda.postpone': 'Postpone Follow-up...',
  'agenda.postpone.title': 'Postpone follow-up',
  'agenda.postpone.caption': 'Review this on',
  'agenda.showInSchedule': 'Show in Schedule',
  'agenda.openProject': 'Edit Project...',
  // F-PLN-57 (Agd_Menu): Activity > Close Activity, PN Level > Edit PN Level...
  'agenda.close': 'Close Activity',
  'agenda.gesture.close': 'Close Activity ({item})',
  'agenda.openLine': 'Edit PN Level...',
  // Agd_Menu.RunAction: what the Tracker says of these two entries when they cannot run (F-PLN-58).
  'agenda.noLine': 'This activity has no PN Level.',
  'agenda.noProject': 'The project of this activity no longer exists: refresh the agenda.',
  'agenda.addSub': 'Add Task...',
  'agenda.commentSaved': 'Comment saved.',
  'agenda.commentGone': '{count} line(s) of the agenda no longer exist or cannot hold a comment: nothing was written for them.',
  'agenda.commentChanged': '{count} comment(s) were changed elsewhere since the agenda was built: they were not overwritten. Read them, then type again.',
  'agenda.readOnlyCell': 'The Agenda is read-only: correct an activity or a task in its window (double-click its line), or in the Schedule. Only the Comments of a line accept a value.',
  'agenda.lineGone': 'This line no longer exists: refresh the agenda.',
};
