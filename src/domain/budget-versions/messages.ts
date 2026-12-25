// What the versions of the budget baseline say (Tracker Dom_Baseline,
// Dom_BaselineEdit): a code, parameters and a default English wording in the
// vocabulary of the workspace ({snapshot}, {computed}, {actual} name the
// scenarios). The interface says them in its language (`versions.<code>`); a
// pack words them its own way with a label of the same key.
import { fillTemplate } from '../util/text';

export const VERSION_MESSAGES = {
  // R-PLN-39, R-BUD-83: what replacing or discarding a draft loses.
  VER_UPDATE_Q: 'Replace the amounts of draft v{version} with the {computed} of today?\n\nEvery line of the draft is taken again from the items and the adjustments. ',
  VER_UPDATE_LINES: 'Its {lines} line(s) are replaced. ',
  VER_UPDATE_LOST: '\n\nLOST: the {count} amount(s) typed by hand in the draft (total {total}) are replaced by the {computed} or removed.\n\n',
  VER_UPDATE_END: 'The versions already approved do not change.',
  VER_DISCARD_Q: 'Discard the open revision, draft v{version}?\n\nIts {lines} line(s) are deleted; the version in force is not touched.',
  VER_DISCARD_LOST: '\n\nLOST: the {count} amount(s) typed by hand in the draft (total {total}).',
  // R-PLN-37, R-BUD-81: the report of a snapshot.
  VER_REPORT_START: 'Baseline v{version} opened as a draft, a copy of the {computed} of today: ',
  VER_REPORT_UPDATE: 'Draft v{version} updated from the {computed} of today: ',
  VER_REPORT_LINES: '{lines} line(s), total {total}.',
  VER_REPORT_NOT_DATED: 'Not dated, included: {amount} on {count} item(s) without a month.',
  VER_REPORT_CANCELLED: 'Actuals of cancelled items, included: {amount} on {count} item(s) (spent: the variance counts them in the estimate at completion).',
  VER_REPORT_END: 'Apply Revision approves the draft; the versions already approved do not change.',
  VER_REPORT_BLANK: 'Baseline v{version} opened as a blank draft: no line yet.\n\nType the amounts on the {snapshot} rows, month by month (one level per month, as the actuals), or paste them. Apply Revision approves the draft; the versions already approved do not change.',
  VER_ORIGIN_FORECAST: 'The {computed} of today',
  VER_ORIGIN_BLANK: 'Blank: no amount, typed in the Budget',
  VER_ORIGIN_FIELD: 'Start the draft from',
  VER_START_FAILED: 'Could not start the revision.\n\n{reason}',
  VER_UPDATE_FAILED: 'Could not update the draft.\n\n{reason}',
  VER_APPLY_FAILED: 'Could not apply the revision.\n\n{reason}',
  VER_DISCARD_FAILED: 'Could not discard the revision.\n\n{reason}',
  VER_APPLIED: 'Baseline v{version} approved. It is now read-only: start a revision to change it again.',
  VER_DISCARDED: 'Revision discarded.',
  VER_UNKNOWN_APPROVER: 'Unknown',
  // F-APP-04 (Set_Demo): what the demonstration says of the drafts it took.
  VER_DEMO_DRAFTS: 'Drafts of the baseline taken from the {computed}: {count} (Apply Revision approves them).',
  VER_DEMO_REFUSED: 'Baseline refused: {reasons}',
  // R-PLN-38, R-BUD-82: typing the draft.
  VER_START_HINT: 'Start Revision opens a draft, blank or a copy of the {computed} of today: its amounts are typed in the {snapshot} rows of the Budget, then Apply Revision approves it.',
  VER_SUBTOTAL: 'This row adds up the baseline rows below it and holds no amount of its own.\n\nType the amounts on the lines of the draft.',
  VER_ADJUSTMENT_LINE: 'The adjustment line of the baseline holds the adjustments of the {computed} total taken by Update Draft: it is not typed.\n\nType the amounts on the lines of the draft.',
  VER_MONTHLY: 'A baseline amount is typed month by month, in the cell of its month.\n\nA column of several months and what is not dated take nothing; paste a row of months to type several at once.',
  VER_HELD: 'This month of the line takes no amount: the draft holds one at another level for this month (one level per month).\n\nClear that amount first, or type on its line.',
  VER_NUMERIC: 'Budget amounts must be numeric.',
  VER_MIXED: 'This paste changes the baseline draft and other rows.\n\nPaste the baseline on its rows alone, then the rest.',
  VER_NOTHING_WRITTEN: 'Nothing was written.\n\n{reason}',
  VER_CELL_NAMED: '{month}, {line}: {reason}',
  VER_CHOSEN_DRAFT: 'Draft v{version} is typed there, on its {snapshot} rows.',
  VER_APPROVED_READ_ONLY: 'Baseline v{version} is approved: it is read-only.',
  VER_NO_REVISION: 'This project has no baseline revision open.',
  VER_DRAFT_LINE: 'This line belongs to the open revision, draft v{version}.\n\nType the amount of a month in its cell (blank deletes it), or paste a row of months. Apply Revision approves the draft.',
  VER_DRAFT_NOT_TYPED: 'This row of draft v{version} is not typed.\n\nType the amounts on the lines of the draft.',
  VER_FROZEN: 'A baseline version is frozen: start a revision to change its amounts.',
  VER_VERSION_RANGE: 'A baseline version is a whole number from 1 to {max}.',
  VER_VERSION_MISSING: 'This project has no baseline version {version}.',
  // R-PLN-40, R-BUD-84: Compare Versions.
  VER_NO_DIFFERENCE: 'No difference between versions {previous} and {current} of project {project}.',
  VER_COMPARE_HEAD: 'Project {project} -- version {previous} to {current}\n{count} item(s) changed, total variance {variance}\n\n',
  VER_COMPARE_LINE: '{change} {label} : {previous} -> {current} ({variance})\n',
  VER_COMPARE_MORE: '... and {count} other item(s).\n',
  VER_COMPARE_NOT_DATED: 'Not dated (included above): v{previous} {previousAmount}, v{current} {currentAmount}.',
  VER_ADDED: 'ADDED',
  VER_REMOVED: 'REMOVED',
  VER_CHANGED: 'CHANGED',
} as const;

export type VersionCode = keyof typeof VERSION_MESSAGES;
export type SayVersion = (code: VersionCode, params?: Record<string, unknown>) => string;

export const sayVersionInEnglish = (vocabulary: Record<string, unknown> = {}): SayVersion => (code, params = {}) => fillTemplate(VERSION_MESSAGES[code], { ...vocabulary, ...params });
