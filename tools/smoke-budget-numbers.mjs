// End-to-end NUMERIC scenario of the financial subsystems on the Tracker pack, on the built single
// file, with the clock fixed on 2027-04-24. Every amount asserted below was computed BY HAND from
// the rules of the Tracker (VBA Dom_Spread.WeightedShares and BalancedParts, Dom_Forecast,
// Dom_BudgetPeriod, Dom_BudgetAdjust, Dom_GroupAdjust, Dom_Baseline, Dom_VarianceCost,
// Dom_EarnedValue, Dom_VarianceAlert), never read from the application: the script only compares.
//
//   A  CR / CRAM Created  2027-03-15, lead time 20 (the type), 1,000.00, Even
//        window Feb 23 - Mar 15: weights 6 x 31 = 186 and 15 x 28 = 420 (606)
//        Feb fix(100000 x 186 / 606) = 306.93, Mar 693.06 + 0.01 = 693.07
//   B  NRE                2027-06-10, lead time 100 typed, 2,500.01, Even
//        window Mar 2 - Jun 10: weights 900, 930, 930, 310 (3070)
//        Mar 732.90, Apr 757.33, May 757.33, Jun 252.44 + 0.01 = 252.45
//   C  5012 Approval      2027-05-20, lead time 30 (the type), 800.00
//        Even: Apr 20 - May 20: weights 341 and 600 (941): 289.90 and 510.10;
//        spread by hand, Apr typed 250.00: 39.90 left not dated
//   Baseline v1 = the forecast: 4,300.01. Then A costs 1,200.00 (Feb 368.31,
//   Mar 831.69) and B moves to 2027-07-10, its lead time 100 typed again (an
//   end typed alone keeps the start, V-281) (window Apr 1 - Jul 10, weights
//   930, 930, 930, 300 (3090): 752.43 x 3, Jul 242.71 + 0.01 = 242.72).
//   Actuals: Feb 99.99 (closed: a reason), Mar 650.25 corrected to 700.00
//   once March is closed, Apr 120.50. Totals typed: FORECAST May 1,500.00
//   (adjustment 237.47), the MANAGED subtotal of April 150.00 (29.50), the
//   ACTUAL total of April 200.00 (50.00 under Unknown PN Level).
//   Variance: BAC 4,300.01, EAC 4,737.48, AC 999.99, VAC -437.47, ETC
//   3,737.49; status month Mar 2027: EV 1,000.00 (A done, B and C not
//   started), PV 1,000 + 2,500.01 x 31/102 = 1,759.81, AC to date 799.99.
// Run after a build: npm run build && node tools/smoke-budget-numbers.mjs.
// SMOKE_SHOT=<prefix> keeps screenshots (<prefix>-<name>-light.png and -dark.png) of the main screens.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { showEveryType } from './smoke-kit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:budget-numbers: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const MATRIX = testId('matrix-line');
const GRID = testId('grid-matrix-line');
const PIVOT = testId('grid-pivot');
const A = 't:LAUNCH_LINK_CR';
const B = 't:DEV_NRE';
const C = 't:LAUNCH_5012_APPROVAL';

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US' });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  // The day of the scenario: April is the current month, February closed by itself, March still open.
  await page.clock.setFixedTime(new Date(2027, 3, 24, 15, 0, 0));

  const cell = (row, column) => `${GRID} tbody td[data-r="${row}"][data-column="${column}"]`;
  const shows = (selector, wanted) => page.waitForFunction(
    ([at, value]) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(value), [selector, wanted],
  ).catch(async () => { throw new Error(`expected "${wanted}" in ${selector}, found "${await page.innerText(selector).catch(() => '(nothing)')}"`); });
  const type = async (row, column, value) => {
    await page.click(cell(row, column));
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
  };
  const command = async (typed, id) => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector(testId('palette'));
    await page.waitForFunction((at) => document.activeElement?.matches(at) === true, testId('palette-input'));
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  const answer = (which) => page.click(`${testId('dialog-question')} [data-answer="${which}"]`);
  const mode = async (label) => {
    const radio = `${MATRIX} [role="radiogroup"] [role="radio"]:has-text("${label}")`;
    await page.click(radio);
    await page.waitForSelector(`${radio}[aria-checked="true"]`);
  };
  /** An amount as shown, whatever groups its thousands: "1 000.00", "1,000.00" -> "1000.00". */
  const plain = (text) => text.replace(/[\s\u00a0\u202f,]/g, '').replace('\u2212', '-');
  /** The Budget view as a table: the headers, and per row its label and its cells by header. */
  const pivotTable = () => page.$eval(PIVOT, (table) => {
    const heads = [...table.querySelectorAll('thead th')].filter((th) => th.getAttribute('data-column')).map((th) => [th.getAttribute('data-column'), th.textContent.trim()]);
    const rows = [...table.querySelectorAll('tbody tr')].map((tr) => {
      const label = (tr.querySelector('td[data-column="label"] .pivot-label__text')?.textContent ?? '').trim();
      const cells = {};
      for (const [column, header] of heads) cells[header] = (tr.querySelector(`td[data-column="${column}"]`)?.textContent ?? '').trim();
      return { label, r: tr.querySelector('td[data-r]')?.getAttribute('data-r') ?? null, cells };
    });
    return { heads, rows };
  });
  /** Waits until the cell of a row (by label, nth of that label) under a header shows the amount. */
  const amount = async (label, header, wanted, nth = 0) => {
    const read = async () => {
      const table = await pivotTable();
      const rows = table.rows.filter((row) => row.label === label);
      return rows[nth] ? plain(rows[nth].cells[header] ?? '(no such column)') : `(no row "${label}"; rows: ${table.rows.map((row) => row.label).join(' | ')})`;
    };
    let found = await read();
    for (let i = 0; i < 80 && found !== wanted; i++) { await page.waitForTimeout(100); found = await read(); }
    if (found !== wanted) throw new Error(`"${label}" under "${header}": expected ${wanted === '' ? '(empty)' : wanted}, found ${found === '' ? '(empty)' : found}`);
  };
  const pcell = (row, column) => `${PIVOT} tbody td[data-r="${row}"][data-column="${column}"]`;
  const at = async (label, header, nth = 0) => {
    const table = await pivotTable();
    const row = table.rows.filter((candidate) => candidate.label === label)[nth];
    const column = table.heads.find(([, text]) => text === header)?.[0];
    if (!row || !column) throw new Error(`no cell "${label}" / "${header}" in the Budget view (rows: ${table.rows.map((r) => r.label).join(' | ')}; columns: ${table.heads.map(([, text]) => text).join(' | ')})`);
    return pcell(row.r, column);
  };
  const typeAt = async (label, header, value, nth = 0) => {
    await page.click(await at(label, header, nth));
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
  };
  const layout = async (label) => {
    const radio = `${testId('pivot')} [role="radio"]:text-is("${label}")`;
    await page.click(radio);
    await page.waitForSelector(`${radio}[aria-checked="true"]`);
  };
  const theme = (name) => page.evaluate((wanted) => { document.documentElement.dataset.theme = wanted; }, name);
  const shot = async (name) => {
    if (!process.env.SMOKE_SHOT) return;
    const was = await page.evaluate(() => document.documentElement.dataset.theme ?? '');
    for (const tone of ['light', 'dark']) {
      await theme(tone);
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}-${tone}.png` });
    }
    await theme(was);
  };

  step = 'first run on the Tracker pack: a project, a part, a PN Level';
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-200');
  await page.fill('#form-project-name', 'Beta');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = await page.evaluate(() => location.hash);
  const base = projectHash.split('/').slice(0, 3).join('/');
  await page.evaluate(() => { location.hash = '#/settings/records/part'; });
  await page.click(testId('records-add'));
  await page.fill('#form-part-number', '0332417130');
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await showEveryType(page);
  await page.evaluate((hash) => { location.hash = hash; }, projectHash);
  await page.waitForSelector(MATRIX);
  await page.click(testId('matrix-add-line'));
  await page.waitForSelector(testId('form-transition'));
  await page.click('#form-transition-part');
  await page.click('[role="option"]:has-text("0332417130")');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-transition'), { state: 'detached' });

  step = 'three activities: their dates, a lead time typed, their costs';
  for (const [column, date] of [[A, '2027-03-15'], [B, '2027-06-10'], [C, '2027-05-20']]) {
    await type(0, column, date);
    await shows(cell(0, column), date);
  }
  await mode('Lead Time');
  await type(0, B, '100');
  await shows(cell(0, B), '100');
  await mode('Forecasted Cost');
  for (const [column, cost, shown] of [[A, '1000', '000.00'], [B, '2500.01', '500.01'], [C, '800', '800.00']]) {
    await type(0, column, cost);
    await shows(cell(0, column), shown);
  }

  step = 'the Spread window of C opens on what Even spread (289.90 and 510.10); April typed 250.00 leaves 39.90 not dated';
  await page.click(cell(0, C), { button: 'right' });
  await page.click('[role="menuitem"][data-command="budget.spread"]');
  await page.waitForSelector(testId('budget-spread'));
  // The months are the shared grid: a cell is read as it shows, and written as in a spreadsheet (selected, typed, Enter).
  const spreadMonth = (month) => `${testId('budget-spread-months')} tr[data-row-id="${month}"] td[data-column="value"]`;
  if (plain(await page.innerText(spreadMonth('2027-04'))) !== '289.90') throw new Error(`the Spread window opens April on ${await page.innerText(spreadMonth('2027-04'))}, expected 289.90`);
  if (plain(await page.innerText(spreadMonth('2027-05'))) !== '510.10') throw new Error(`the Spread window opens May on ${await page.innerText(spreadMonth('2027-05'))}, expected 510.10`);
  await page.click(spreadMonth('2027-04'));
  await page.keyboard.type('250');
  await page.keyboard.press('Enter');
  for (const wanted of ['760.10 USD', '39.90']) await shows(testId('budget-spread-totals'), wanted);
  await shot('spread');
  await page.click(testId('budget-spread-save'));
  await page.waitForSelector(testId('budget-spread'), { state: 'detached' });

  step = 'the Budget view, FORECAST: every month to the cent, the rows that add up, the total of 4,300.01';
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  const filters = async (change) => {
    await page.click(testId('pivot-filters-open'));
    await page.waitForSelector(testId('pivot-filters'));
    await change();
    await page.click(testId('pivot-filters-apply'));
    await page.waitForSelector(testId('pivot-filters'), { state: 'detached' });
  };
  await filters(async () => {
    await page.fill(testId('pivot-filters-start'), '2027-01');
    await page.fill(testId('pivot-filters-end'), '2027-08');
    await page.check(testId('pivot-filters-total'));
  });
  await shows(`${PIVOT} thead`, 'Jul 2027');
  const TOTAL = (await pivotTable()).rows[0].label;
  const PN = 'P/N 0332417130';
  const NAME = { A: 'CR / CRAM Created', B: 'NRE', C: '5012 Approval' };
  const first = {
    [NAME.A]: { 'Feb 2027': '306.93', 'Mar 2027': '693.07', 'Apr 2027': '', 'Total': '1000.00' },
    [NAME.B]: { 'Feb 2027': '', 'Mar 2027': '732.90', 'Apr 2027': '757.33', 'May 2027': '757.33', 'Jun 2027': '252.45', 'Jul 2027': '', 'Total': '2500.01' },
    [NAME.C]: { 'Apr 2027': '250.00', 'May 2027': '510.10', 'Jun 2027': '', 'Total': '800.00' },
    [PN]: { 'Jan 2027': '', 'Feb 2027': '306.93', 'Mar 2027': '1425.97', 'Apr 2027': '1007.33', 'May 2027': '1267.43', 'Jun 2027': '252.45', 'Jul 2027': '', 'Total': '4300.01' },
    [TOTAL]: { 'Feb 2027': '306.93', 'Mar 2027': '1425.97', 'Apr 2027': '1007.33', 'May 2027': '1267.43', 'Jun 2027': '252.45', 'Total': '4300.01' },
  };
  const amounts = async (table) => { for (const [label, cells] of Object.entries(table)) for (const [header, wanted] of Object.entries(cells)) await amount(label, header, wanted); };
  await amounts(first);
  await shot('forecast');

  step = 'the baseline: v1 takes the forecast of today (4,300.01, the not dated included) and is approved';
  const versions = async (work) => {
    await command('baseline versions', 'budget.versions');
    await page.waitForSelector(testId('versions-manager'));
    await work();
    await page.click(`${testId('versions-manager')} button:has-text("Close")`);
    await page.waitForSelector(testId('versions-manager'), { state: 'detached' });
  };
  await versions(async () => {
    await page.click(testId('versions-start-open'));
    await page.waitForSelector(testId('versions-start'));
    await page.click(testId('versions-start-ok'));
    await page.waitForSelector(testId('versions-start'), { state: 'detached' });
    await shows(testId('dialog-message'), 'Baseline v1 opened as a draft');
    await page.click(`${testId('dialog-message')} button`);
    await page.waitForSelector(testId('dialog-message'), { state: 'detached' });
    await page.click(testId('versions-apply-open'));
    await page.waitForSelector(testId('versions-apply'));
    await page.fill('#versions-approver', 'J. Smith');
    await page.fill('#versions-reference', 'ECR-12');
    await page.click(testId('versions-apply-ok'));
    await page.waitForSelector(testId('versions-apply'), { state: 'detached' });
    await shows(testId('versions-table'), 'CURRENT');
    if (!plain(await page.innerText(testId('versions-table'))).includes('4300.01')) throw new Error(`the versions do not show the total of v1, 4,300.01: ${await page.innerText(testId('versions-table'))}`);
    await shot('versions');
  });
  await layout('Baseline');
  await amounts(first);
  for (const label of [NAME.C, TOTAL]) await amount(label, 'Not dated', '39.90');

  step = 'after the baseline: A costs 1,200.00 (368.31 and 831.69), B moves to 2027-07-10 (752.43 x 3 and 242.72)';
  await page.evaluate((hash) => { location.hash = hash; }, projectHash);
  await page.waitForSelector(MATRIX);
  await mode('Forecasted Cost');
  await type(0, A, '1200');
  await shows(cell(0, A), '200.00');
  await mode('Dates');
  await type(0, B, '2027-07-10');
  await shows(cell(0, B), '2027-07-10');
  // V-281 (Dom_StartDate.LeadKeepingStart): an end typed alone keeps the Start Date shown (Mar 2) and stretches
  // the lead time to 130; the lead time 100 typed again moves the start to Apr 1, the window computed above.
  await mode('Lead Time');
  await shows(cell(0, B), '130');
  await type(0, B, '100');
  await shows(cell(0, B), '100');
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  await layout('Forecast');
  const second = {
    [NAME.A]: { 'Feb 2027': '368.31', 'Mar 2027': '831.69', 'Total': '1200.00' },
    [NAME.B]: { 'Mar 2027': '', 'Apr 2027': '752.43', 'May 2027': '752.43', 'Jun 2027': '752.43', 'Jul 2027': '242.72', 'Total': '2500.01' },
    [NAME.C]: { 'Apr 2027': '250.00', 'May 2027': '510.10', 'Not dated': '39.90', 'Total': '800.00' },
    [TOTAL]: { 'Feb 2027': '368.31', 'Mar 2027': '831.69', 'Apr 2027': '1002.43', 'May 2027': '1262.53', 'Jun 2027': '752.43', 'Jul 2027': '242.72', 'Not dated': '39.90', 'Total': '4500.01' },
  };
  await amounts(second);

  step = 'actuals from the entry form: March 650.25 and April 120.50; the closing of March is offered from the 20th, not now';
  const entry = async (month, value) => {
    await command('Add Entry', 'budget.entry');
    const offered = await page.waitForSelector(testId('dialog-question'), { timeout: 1500 }).then(() => true, () => false);
    if (offered) await answer('no');
    await page.waitForSelector(testId('budget-entry'));
    await page.selectOption(testId('budget-entry-type'), 'MANAGED');
    await page.selectOption(testId('budget-entry-category'), 'TOOLING');
    await page.fill(testId('budget-entry-month'), month);
    await page.fill(testId('budget-entry-amount'), value);
    await page.click(testId('budget-entry-save'));
    await page.waitForSelector(testId('budget-entry'), { state: 'detached' });
    return offered;
  };
  const offeredFirst = await entry('2027-03', '650.25');
  if (!offeredFirst) throw new Error('on the 24th, the closing of March was not offered');
  if (await entry('2027-04', '120.50')) throw new Error('the closing of March was offered twice in the session');
  await layout('Actual');
  for (const [label, header, wanted] of [['TOOLING', 'Mar 2027', '650.25'], ['TOOLING', 'Apr 2027', '120.50'], [TOTAL, 'Total', '770.75']]) await amount(label, header, wanted);

  step = 'a closed month: February (closed by itself) takes 99.99 only with a reason, kept in the journal';
  await typeAt('TOOLING', 'Feb 2027', '99.99');
  await page.waitForSelector(testId('pivot-reason'));
  await shows(testId('pivot-reason'), 'Feb 2027 is closed for the actuals');
  await page.click(`${testId('pivot-reason')} button:has-text("Cancel")`);
  await page.waitForSelector(testId('pivot-reason'), { state: 'detached' });
  await amount('TOOLING', 'Feb 2027', '');
  await typeAt('TOOLING', 'Feb 2027', '99.99');
  await page.waitForSelector(testId('pivot-reason'));
  await page.fill(testId('pivot-reason-text'), 'late invoice');
  await page.click(testId('pivot-reason-save'));
  await page.waitForSelector(testId('pivot-reason'), { state: 'detached' });
  await amount('TOOLING', 'Feb 2027', '99.99');

  step = 'Close Month closes March, the oldest open month that has ended; 650.25 is then corrected to 700.00 with a reason';
  await command('Periods of the actuals', 'budget.periods');
  await page.waitForSelector(testId('budget-periods'));
  await shows(testId('budget-periods-closed'), 'Feb 2027');
  await page.click(testId('budget-periods-close'));
  await shows(testId('dialog-question'), 'Mar 2027');
  await answer('yes');
  await shows(testId('budget-periods-closed'), 'Mar 2027');
  await shot('periods');
  await page.click(`${testId('budget-periods')} button:has-text("Close"):not(${testId('budget-periods-close')})`);
  await page.waitForSelector(testId('budget-periods'), { state: 'detached' });
  await typeAt('TOOLING', 'Mar 2027', '700');
  await page.waitForSelector(testId('pivot-reason'));
  await shows(testId('pivot-reason'), 'Mar 2027 is closed for the actuals');
  await page.fill(testId('pivot-reason-text'), 'credit note');
  await page.click(testId('pivot-reason-save'));
  await page.waitForSelector(testId('pivot-reason'), { state: 'detached' });
  await amount('TOOLING', 'Mar 2027', '700.00');
  await page.click(await at('TOOLING', 'Mar 2027'), { button: 'right' });
  await page.click('[role="menuitem"]:has-text("Corrections of this Month...")');
  const report = async () => {
    await page.waitForSelector(testId('dialog-report'));
    const text = await page.inputValue(`${testId('dialog-report')} textarea`);
    await page.click(`${testId('dialog-report')} button:has-text("OK")`);
    await page.waitForSelector(testId('dialog-report'), { state: 'detached' });
    return text;
  };
  const journal = await report();
  if (!journal.includes('650.25 -> 700.00  (credit note)')) throw new Error(`the correction of March is not in the journal: ${journal}`);
  // F-BUD-21: the journal of the project names the month and the line of each correction, the most recent first.
  await command('Corrections of the Actuals', 'budget.corrections');
  const all = await report();
  for (const wanted of ['Project P-200: 2 correction(s) of a closed month', 'Mar 2027  MANAGED | TOOLING\n    650.25 -> 700.00  (credit note)', 'Feb 2027  MANAGED | TOOLING\n    (none) -> 99.99  (late invoice)']) {
    if (!all.includes(wanted)) throw new Error(`the journal of the project misses "${wanted}": ${all}`);
  }
  await amount(TOTAL, 'Total', '920.49');

  step = 'ACTUAL, totals typed: the MANAGED subtotal of April 150.00 holds 29.50 on its Adjustment line; the total 200.00 records 50.00 under Unknown PN Level';
  const adjust = async (title, difference, reason) => {
    await page.waitForSelector(testId('adjust-ask'));
    await shows(testId('adjust-ask'), title);
    if (difference) await shows(testId('adjust-ask'), difference);
    await page.fill('#adjust-reason', reason);
    await page.click(testId('adjust-ask-save'));
    await page.waitForSelector(testId('adjust-ask'), { state: 'detached' });
  };
  await typeAt('MANAGED', 'Apr 2027', '150');
  await adjust('Adjust a Subtotal - Apr 2027', 'Its Adjustment line holds the difference, 29.50 USD.', 'Accrual');
  await amount('MANAGED', 'Apr 2027', '150.00');
  await typeAt(TOTAL, 'Apr 2027', '200');
  await adjust('Adjust a Subtotal - Apr 2027', 'Its Adjustment line holds the difference, 50.00 USD.', 'Unallocated invoice');
  await amount(TOTAL, 'Apr 2027', '200.00');
  await amount('Unknown PN Level', 'Apr 2027', '50.00');
  await amount('TOOLING', 'Apr 2027', '120.50');
  await amount('ADJUSTMENT', 'Apr 2027', '29.50');
  for (const [header, wanted] of [['Feb 2027', '99.99'], ['Mar 2027', '700.00'], ['Total', '999.99']]) await amount(TOTAL, header, wanted);
  await shot('actual');

  step = 'FORECAST, the total of May typed 1,500.00: its adjustment holds 237.47; the lines keep their amounts';
  await layout('Forecast');
  await typeAt(TOTAL, 'May 2027', '1500');
  await page.waitForSelector(testId('adjust-ask'));
  await adjust('Forecast Total - May 2027', '', 'Quote received');
  await amount(TOTAL, 'May 2027', '1500.00');
  await amount(TOTAL, 'Total', '4737.48');
  await amount(NAME.B, 'May 2027', '752.43');
  await amount(NAME.C, 'May 2027', '510.10');
  const adjustments = (await pivotTable()).rows.filter((row) => row.label === 'ADJUSTMENT').length;
  await amount('ADJUSTMENT', 'May 2027', '237.47', adjustments - 1);
  await shot('forecast-adjusted');

  step = 'the Budget Variance report: the sections as tables';
  const VIEW = testId('variance-view');
  const section = (id) => `${testId(`variance-section-${id}`)}`;
  const sectionRows = (id) => page.$$eval(`${section(id)} tr`, (rows) => rows.map((tr) => [...tr.querySelectorAll('th,td')].map((cell) => cell.textContent.trim())));
  await command('Budget Variance', 'variance.open');
  await page.waitForSelector(VIEW);
  step = 'Budget Variance: the information line, and every line of the table (BAC 4,300.01, EAC 4,737.48, AC 999.99)';
  const INFO = testId('variance-info');
  for (const wanted of ['Project P-200', 'reference: baseline v1', 'status month: Mar 2027', '10% of the forecast: 3 months']) await shows(INFO, wanted);
  await page.click(testId('variance-filters-open'));
  await page.waitForSelector(testId('variance-filters'));
  await page.check(testId('variance-filter-total'));
  await page.click(testId('variance-filters-apply'));
  await shows(INFO, 'project total: shown');
  /** The rows of a section by their first cell, amounts without what groups their thousands. */
  const rowsOf = async (id) => (await sectionRows(id)).filter((row) => row.length > 1).map((row) => [row[0], ...row.slice(1).map(plain)]);
  const expectRow = async (id, label, wanted) => {
    const rows = await rowsOf(id);
    const row = rows.find((candidate) => candidate[0] === label);
    if (!row) throw new Error(`section ${id}: no row "${label}" (rows: ${rows.map((candidate) => candidate[0]).join(' | ')})`);
    const found = row.slice(1, 1 + wanted.length);
    if (found.join(' | ') !== wanted.join(' | ')) throw new Error(`section ${id}, "${label}": expected ${wanted.join(' | ')}, found ${found.join(' | ')}`);
  };
  //                                   BAC        EAC        AC        VAC        ETC
  await expectRow('lines', 'PROJECT TOTAL', ['4300.01', '4737.48', '999.99', '-437.47', '3737.49']);
  await expectRow('lines', 'Project level', ['0.00', '0.00', '920.49', '-', '-920.49']);
  await expectRow('lines', 'TOOLING', ['0.00', '0.00', '920.49', '-', '-920.49']);
  await expectRow('lines', PN, ['4300.01', '4500.01', '0.00', '-200.00', '4500.01']);
  await expectRow('lines', `0332417130 - ${NAME.A}`, ['1000.00', '1200.00', '0.00', '-200.00', '1200.00']);
  await expectRow('lines', `0332417130 - ${NAME.B}`, ['2500.01', '2500.01', '0.00', '-', '2500.01']);
  await expectRow('lines', `0332417130 - ${NAME.C}`, ['800.00', '800.00', '0.00', '-', '800.00']);
  await expectRow('lines', 'ADJUSTMENT / MANAGED', ['0.00', '237.47', '29.50', '-237.47', '207.97']);
  await expectRow('lines', 'ADJUSTMENT / UNKNOWN', ['0.00', '0.00', '50.00', '-', '-50.00']);
  // R-VAR-10: the activities by their names, whatever their identifiers.
  const activityOrder = (await rowsOf('lines')).map((row) => row[0]).filter((label) => label.startsWith('0332417130 - '));
  if (activityOrder.join(' | ') !== [NAME.C, NAME.A, NAME.B].map((name) => `0332417130 - ${name}`).join(' | ')) throw new Error(`the activities of the report are not in the order of their names: ${activityOrder.join(' | ')}`);

  step = 'Budget Variance: the cost indicators, the commitments, the earned value at the end of March, the months';
  // AC / BAC = 999.99 / 4,300.01; AC / EAC = 999.99 / 4,737.48; VAC / BAC = -437.47 / 4,300.01. MANAGED: AC 949.99.
  await expectRow('indicators', 'Project', ['23.3%', '21.1%', '-10.2%']);
  await expectRow('indicators', 'MANAGED', ['22.1%', '20.1%', '-10.2%']);
  // Available = BAC - AC - open; Left to commit = EAC - AC - open.
  for (const [label, wanted] of [['Open commitments', '0.00'], ['Available', '3300.02'], ['Left to commit', '3737.49'], ['Original budget', '4300.01'], ['Approved changes', '0.00']]) await expectRow('commitments', label, [wanted]);
  // A is over (1,000.00 earned), B (window Apr 1 - Jul 10) and C not started. PV: B planned Mar 1 - Jun 10, 31 days of 102.
  // CPI 1,000.00 / 799.99 = 1.25; SPI 1,000.00 / 1,759.81 = 0.57; TCPI 3,300.01 / 3,500.02 = 0.94.
  //                                  PV         EV         AC       CV         SV         CPI     SPI     TCPI    AC counted
  await expectRow('earned', 'Project', ['1759.81', '1000.00', '799.99', '+200.01', '-759.81', '1.25', '0.57', '0.94', '799.99']);
  await expectRow('earned', 'MANAGED', ['1759.81', '1000.00', '799.99', '+200.01', '-759.81', '1.25', '0.57', '0.94', '799.99']);
  await expectRow('orders', 'Actuals with no purchase order', ['999.99']);
  //                                   BAC        forecast   actual    forecast - actual
  await expectRow('monthly', 'Feb 2027', ['306.93', '368.31', '99.99', '+268.32']);
  await expectRow('monthly', 'Mar 2027', ['1425.97', '831.69', '700.00', '+131.69']);
  await expectRow('monthly', 'Apr 2027', ['1007.33', '1002.43', '200.00', '+802.43']);
  await expectRow('monthly', 'May 2027', ['1267.43', '1500.00', '0.00', '+1500.00']);
  await expectRow('monthly', 'Jun 2027', ['252.45', '752.43', '0.00', '+752.43']);
  await expectRow('monthly', 'Jul 2027', ['0.00', '242.72', '0.00', '+242.72']);
  await shows(section('monthly'), 'Not dated, in no month: budget 39.90, forecast 39.90, actual 0.00.');
  // The months past, and the current one once it holds an actual, are judged: all three are over 10% of their forecast.
  const flagged = await page.$$eval(`${section('monthly')} tbody tr`, (rows) => rows.filter((tr) => [...tr.querySelectorAll('td')].some((td) => (td.getAttribute('style') ?? '').includes('--red-tint'))).map((tr) => tr.querySelector('td')?.textContent.trim()));
  if (flagged.join(', ') !== 'Feb 2027, Mar 2027, Apr 2027') throw new Error(`the months flagged are "${flagged.join(', ')}", expected Feb 2027, Mar 2027, Apr 2027`);
  await shot('variance');

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:budget-numbers: OK - spread to the cent (Even by days, by hand, not dated), baseline v1 4,300.01, forecast moved and re-spread, actuals with a closed month corrected with its reason, three totals typed (237.47, 29.50, 50.00), variance BAC 4,300.01 / EAC 4,737.48 / AC 999.99, earned value PV 1,759.81 / EV 1,000.00, three months flagged.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: `${process.env.SMOKE_SHOT}-failure.png` }).catch(() => undefined);
  console.error(`smoke:budget-numbers: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
