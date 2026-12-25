// The versions of the baseline of the Tracker (Dom_Baseline, Dom_BaselineEdit,
// Bud_Baseline): the exact wording of the original, as labels over the texts
// of the engine (`versions.<code>`). Nothing here is code.
// "this cannot be undone" is left out of the two LOST sentences: here every
// gesture is one entry of the history (docs/parite/remplacements.md).
export const versionLabels: Record<string, string> = {
  'versions.VER_UPDATE_Q': 'Replace the amounts of draft v{version} with the forecast of today?\n\nEvery line of the draft is taken again from the activities and the adjustments. ',
  'versions.VER_UPDATE_LOST': '\n\nLOST: the {count} amount(s) typed by hand in the draft (total {total}) are replaced by the forecast or removed.\n\n',
  'versions.VER_REPORT_START': 'Baseline v{version} opened as a draft, a copy of the forecast of today: ',
  'versions.VER_REPORT_UPDATE': 'Draft v{version} updated from the forecast of today: ',
  'versions.VER_REPORT_NOT_DATED': 'Not dated, included: {amount} on {count} activity(ies) without a month (the Not dated column of the Budget).',
  'versions.VER_REPORT_CANCELLED': 'Actuals of cancelled activities, included: {amount} on {count} activity(ies) (spent: the Variance counts them in the EAC).',
  'versions.VER_REPORT_BLANK': 'Baseline v{version} opened as a blank draft: no line yet.\n\nThe Budget shows the ALL view: type the amounts on the BASELINE rows, month by month (one level per month, as the actuals), or paste them. Apply Revision approves the draft; the versions already approved do not change.',
  'versions.VER_ORIGIN_FORECAST': 'The forecast of today',
  // F-APP-04 (Set_Demo.CreateDemo): the lines of the report of the Demo Workbook.
  'versions.VER_DEMO_DRAFTS': 'Baseline drafts taken from the forecast: {count} (Budget > Baseline > Apply Revision approves them).',
  'versions.VER_DEMO_REFUSED': 'Baseline refused: {reasons}',
  'versions.VER_START_HINT': 'Budget > Baseline > Start Revision opens a draft, blank or a copy of the forecast of today: its amounts are typed in the BASELINE rows of the Budget, then Apply Revision approves it.',
  'versions.VER_ADJUSTMENT_LINE': 'The ADJUSTMENT line of the baseline holds the adjustments of the forecast total taken by Update Draft from Forecast: it is not typed.\n\nType the amounts on the lines of the draft.',
  'versions.VER_MONTHLY': 'A baseline amount is typed month by month, in the cell of its month.\n\nA yearly column, Before, After and Not dated take nothing; paste a row of months to type several at once.',
  'versions.VER_HELD': 'This month of the line takes no amount: the draft holds one at another level for this budget type and month (one level per month).\n\nClear that amount first, or type on its line.',
  'versions.VER_MIXED': 'This paste changes the baseline draft and other rows (FORECAST, ACTUAL, a total).\n\nPaste the baseline on its rows alone, then the rest.',
  'versions.VER_CHOSEN_DRAFT': 'Draft v{version} is typed there, on its BASELINE rows.',
  'versions.VER_FROZEN': 'This baseline amount is frozen: it is the forecast as it was when the baseline was taken.\n\nBaseline > Start Revision takes the forecast of today into a new version; Update Draft from Forecast takes it again into the open revision.',
};
