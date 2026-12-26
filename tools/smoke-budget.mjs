// End-to-end smoke test of the budget on the Tracker pack, on the built single
// file: a currency is added in the Currencies window; a Forecasted Cost typed
// in the PN Level Schedule is spread by hand in the Spread window, after
// which its cell is locked and offers that window; an ACTUAL is saved from
// the entry form; the periods window closes a month. Then the Budget view
// (the pivot of the project): a forecast month typed and two months pasted
// on the line of an activity are written back to its cost; the list of what
// a cell adds up opens the activity; an ACTUAL typed is undone; a closed
// month is refused without a reason and corrected with one, kept in the
// journal; the entries of the project are listed read-only; another
// currency converts the amounts and locks the view; the draft of the
// baseline is typed and pasted, and one undo takes the paste back. Run after
// a build: npm run build && node tools/smoke-budget.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { planVersions } from './smoke-budget-plan.mjs';
import { builtApp, testId, showEveryType } from './smoke-kit.mjs';

const { url, chromium } = builtApp('smoke:budget');

const MATRIX = testId('matrix-line');
const GRID = testId('grid-matrix-line');
const TYPE = 't:LAUNCH_LINK_CR';

// The clock of the page is injected: the script reads the same day whatever the day it runs (before the
// 20th, the day from which the previous month is offered for closing; the months of the fixture ahead).
const TODAY = new Date(2026, 11, 10, 10, 0, 0);

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.clock.setFixedTime(TODAY);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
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
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  const answer = (which) => page.click(`${testId('dialog-question')} [data-answer="${which}"]`);
  const mode = async (label) => {
    const radio = `${MATRIX} [role="radiogroup"] [role="radio"]:has-text("${label}")`;
    await page.click(radio);
    await page.waitForSelector(`${radio}[aria-checked="true"]`);
  };

  step = 'first run on the Tracker pack: a project, a part, a PN Level and an activity';
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = await page.evaluate(() => location.hash);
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
  await type(0, TYPE, '2027-03-15');
  await shows(cell(0, TYPE), '2027-03-15');

  step = 'the Currencies window: a currency added with its rate';
  await command('Currencies', 'budget.currencies');
  await page.waitForSelector(testId('budget-currencies'));
  await shows(testId('budget-currencies-list'), 'USD');
  await page.fill(testId('budget-currency-code'), 'eur');
  await page.fill(testId('budget-currency-rate'), '1.1');
  await page.click(testId('budget-currency-add'));
  await shows(testId('budget-currency-EUR'), '1.1');
  await page.fill(testId('budget-currency-code'), 'EURO');
  await page.click(testId('budget-currency-add'));
  await page.waitForSelector(testId('dialog-message'));
  await page.click(`${testId('dialog-message')} button`);
  await page.waitForSelector(testId('dialog-message'), { state: 'detached' });
  await page.click(`${testId('budget-currencies')} button:has-text("Close")`);
  await page.waitForSelector(testId('budget-currencies'), { state: 'detached' });

  step = 'a Forecasted Cost typed in the PN Level Schedule; the legend of the mode';
  await mode('Forecasted Cost');
  await shows(testId('matrix-legend'), 'grey: locked, yellow: converted');
  await type(0, TYPE, '1000');
  await shows(cell(0, TYPE), '000.00');

  step = 'the Spread window from the menu of the cell: one month typed, the spread becomes manual';
  await page.click(cell(0, TYPE), { button: 'right' });
  await page.click('[role="menuitem"][data-command="budget.spread"]');
  await page.waitForSelector(testId('budget-spread'));
  // The months are the shared grid: the cell is selected, the amount typed, Enter keeps it.
  await page.click(`${testId('budget-spread-months')} tr[data-row-id="2027-03"] td[data-column="value"]`);
  await page.keyboard.type('400');
  await page.keyboard.press('Enter');
  await shows(testId('budget-spread-totals'), '706.93 USD');
  await page.click(testId('budget-spread-save'));
  await page.waitForSelector(testId('budget-spread'), { state: 'detached' });

  step = 'the cost of a manual spread is not typed in the cell: the cell offers the Spread window';
  await type(0, TYPE, '250');
  await shows(testId('dialog-question'), 'The spread of this activity is manual');
  await shows(testId('dialog-question'), 'Adjust the spread?');
  await answer('yes');
  // R-SMX-49 (V-285, Dom_CostView.RaisedQuestion): the months (706.93) are above the amount typed: said and asked before the window opens.
  await shows(testId('dialog-question'), 'already add up to 706.93 USD, more than the 250.00 USD typed');
  await answer('yes');
  await page.waitForSelector(testId('budget-spread'));
  await page.click(`${testId('budget-spread')} button:has-text("Cancel")`);
  await page.waitForSelector(testId('budget-spread'), { state: 'detached' });
  await shows(cell(0, TYPE), '000.00');

  step = 'the entry form: an ACTUAL of the current month';
  const today = TODAY;
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  await command('Add Entry', 'budget.entry');
  // The 10th of the month: the previous month is not offered for closing yet (it is from the 20th), the form opens at once.
  await page.waitForSelector(testId('budget-entry'));
  if (await page.$(testId('dialog-question'))) throw new Error('the closing of the previous month was offered before the 20th');
  await page.selectOption(testId('budget-entry-type'), 'MANAGED');
  await page.selectOption(testId('budget-entry-category'), 'TOOLING');
  await page.fill(testId('budget-entry-month'), month);
  await page.fill(testId('budget-entry-amount'), '120.50');
  await page.click(testId('budget-entry-save'));
  await page.waitForSelector(testId('budget-entry'), { state: 'detached' });

  step = 'the periods window: Close Month asks, then says which month is closed';
  await command('Periods of the actuals', 'budget.periods');
  await page.waitForSelector(testId('budget-periods'));
  const before = await page.innerText(testId('budget-periods-closed'));
  await page.click(testId('budget-periods-close'));
  await page.waitForSelector(testId('dialog-question'));
  await answer('yes');
  await page.waitForFunction(([at, was]) => (document.querySelector(at)?.textContent ?? '') !== was, [testId('budget-periods-closed'), before]);
  await page.click(`${testId('budget-periods')} button:has-text("Close"):not(${testId('budget-periods-close')})`);
  await page.waitForSelector(testId('budget-periods'), { state: 'detached' });

  step = 'the Budget view: the tree of the project, its notice and the summary of the filters';
  const PIVOT = testId('grid-pivot');
  const monthName = (year, index) => `${new Date(year, index, 1).toLocaleString('en-US', { month: 'short' })} ${new Date(year, index, 1).getFullYear()}`;
  const NOW = monthName(today.getFullYear(), today.getMonth());
  const CLOSED = monthName(today.getFullYear(), today.getMonth() - 1);
  const closedDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const closedKey = `${closedDate.getFullYear()}-${String(closedDate.getMonth() + 1).padStart(2, '0')}`;
  const pcell = (row, column) => `${PIVOT} tbody td[data-r="${row}"][data-column="${column}"]`;
  const columnOf = async (header) => {
    const found = await page.$$eval(`${PIVOT} thead th`, (nodes, wanted) => nodes.find((node) => node.textContent.trim() === wanted)?.getAttribute('data-column') ?? null, header);
    if (!found) throw new Error(`no column "${header}" in the Budget view`);
    return found;
  };
  const rowOf = async (label, nth = 0) => {
    const found = await page.$$eval(`${PIVOT} tbody tr`, (nodes, wanted) => nodes
      .filter((node) => (node.querySelector('td[data-column="label"] .pivot-label__text')?.textContent ?? '').trim() === wanted)
      .map((node) => node.querySelector('td[data-r]')?.getAttribute('data-r') ?? null), label);
    if (found[nth] == null) throw new Error(`no row "${label}" in the Budget view`);
    return found[nth];
  };
  const at = async (label, header, nth = 0) => pcell(await rowOf(label, nth), await columnOf(header));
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
  const filters = async (change) => {
    await page.click(testId('pivot-filters-open'));
    await page.waitForSelector(testId('pivot-filters'));
    await change();
    await page.click(testId('pivot-filters-apply'));
    await page.waitForSelector(testId('pivot-filters'), { state: 'detached' });
  };
  const base = projectHash.split('/').slice(0, 3).join('/');
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  await shows(testId('pivot-notice'), 'Amounts in USD');
  await shows(testId('pivot-summary'), 'Project: P-100 - Alpha');
  await shows(testId('pivot-summary'), 'View: FORECAST');
  // The months worked on, side by side: the month closed, the current month, and the months of the forecast.
  await filters(async () => {
    await page.fill(testId('pivot-filters-start'), closedKey < '2027-01' ? closedKey : '2027-01');
    await page.fill(testId('pivot-filters-end'), month > '2027-06' ? month : '2027-06');
  });
  await shows(`${PIVOT} thead`, 'Mar 2027');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '400.00');

  step = 'Budget view, FORECAST: a month typed on the line of an activity is written back to its cost; a paste over two months asks once';
  await typeAt('CR / CRAM Created', 'Mar 2027', '450');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '450.00');
  await shows(await at('P/N 0332417130', 'Mar 2027'), '450.00');
  await page.evaluate(() => navigator.clipboard.writeText('100\t200'));
  await page.click(await at('CR / CRAM Created', 'Apr 2027'));
  await page.click(await at('CR / CRAM Created', 'May 2027'), { modifiers: ['Shift'] });
  await page.keyboard.press('Control+V');
  await shows(testId('dialog-question'), 'Change 2 month(s) of the forecast of 1 activity?');
  await answer('yes');
  await shows(await at('CR / CRAM Created', 'Apr 2027'), '100.00');
  await shows(await at('CR / CRAM Created', 'May 2027'), '200.00');
  // 306.93 before March, 450 + 100 + 200 typed, 293.07 not dated: the row adds up to the new cost.
  await shows(await at('CR / CRAM Created', 'Total'), '350.00');

  step = 'Budget view: the list of what a cell adds up opens the activity';
  await page.click(await at('P/N 0332417130', 'Mar 2027'));
  await page.click(testId('pivot-listCell'));
  await page.waitForSelector(testId('pivot-list'));
  await shows(testId('pivot-list-context'), 'Mar 2027');
  await shows(testId('pivot-list'), 'CR / CRAM Created');
  await shows(testId('pivot-list'), '450.00');
  await page.click(testId('pivot-list-open'));
  await page.waitForSelector(testId('form-activity'));
  await page.click(testId('form-cancel'));
  await page.waitForSelector(testId('form-activity'), { state: 'detached' });

  step = 'Budget view, ACTUAL: an amount typed, undone; a closed month is refused without a reason, then corrected with one';
  await layout('Actual');
  await shows(await at('TOOLING', NOW), '120.50');
  await typeAt('TOOLING', NOW, '200');
  await shows(await at('TOOLING', NOW), '200.00');
  await page.keyboard.press('Control+Z');
  await shows(await at('TOOLING', NOW), '120.50');
  await typeAt('TOOLING', CLOSED, '55');
  await page.waitForSelector(testId('pivot-reason'));
  await shows(testId('pivot-reason'), `${CLOSED} is closed for the actuals`);
  await page.click(`${testId('pivot-reason')} button:has-text("Cancel")`);
  await page.waitForSelector(testId('pivot-reason'), { state: 'detached' });
  if ((await page.innerText(await at('TOOLING', CLOSED))).trim() !== '') throw new Error('a correction without its reason was written');
  await typeAt('TOOLING', CLOSED, '55');
  await page.waitForSelector(testId('pivot-reason'));
  await page.click(testId('pivot-reason-save'));
  await shows(`${testId('pivot-reason')} [role="alert"]`, 'Give the reason of the correction.');
  await page.fill(testId('pivot-reason-text'), 'late invoice');
  await page.click(testId('pivot-reason-save'));
  await page.waitForSelector(testId('pivot-reason'), { state: 'detached' });
  await shows(await at('TOOLING', CLOSED), '55.00');
  await page.click(await at('TOOLING', CLOSED), { button: 'right' });
  await page.click('[role="menuitem"]:has-text("Corrections of this Month...")');
  await page.waitForSelector(testId('dialog-report'));
  if (!(await page.inputValue(`${testId('dialog-report')} textarea`)).includes('(none) -> 55.00  (late invoice)')) throw new Error('the correction is not in the journal with its reason');
  await page.click(`${testId('dialog-report')} button:has-text("OK")`);
  await page.waitForSelector(testId('dialog-report'), { state: 'detached' });

  step = 'Budget view: the read-only list of the entries of the project, and the details of one';
  await page.click(await at('TOOLING', NOW), { button: 'right' });
  await page.click('[role="menuitem"]:has-text("Budget Entries...")');
  await page.waitForSelector(testId('pivot-list'));
  await shows(testId('pivot-list'), 'Budget Entries (read-only)');
  await shows(testId('pivot-list-context'), '2 entry(ies) - amounts in USD');
  await page.click(testId('pivot-list-open'));
  await page.waitForSelector(testId('dialog-report'));
  const details = await page.inputValue(`${testId('dialog-report')} textarea`);
  if (!details.includes('Amount: 55.00 USD') || !details.includes('Budget entries are read-only here')) throw new Error(`the details of the entry are not shown: ${details}`);
  await page.click(`${testId('dialog-report')} button:has-text("OK")`);
  await page.waitForSelector(testId('dialog-report'), { state: 'detached' });
  await page.click(`${testId('pivot-list')} button:has-text("Close")`);
  await page.waitForSelector(testId('pivot-list'), { state: 'detached' });

  step = 'Budget view: another currency converts the amounts and locks the view';
  await filters(() => page.selectOption(testId('pivot-filters-currency'), 'EUR'));
  await page.waitForSelector(testId('pivot-banner'));
  await shows(testId('pivot-banner'), 'it is read-only');
  await shows(testId('pivot-notice'), 'READ-ONLY -- amounts converted from USD (the currency of the project) to EUR at 1 USD = 0.9091 EUR.');
  await shows(await at('TOOLING', NOW), '109.55');
  await typeAt('TOOLING', NOW, '5');
  await shows(await at('TOOLING', NOW), '109.55');
  await filters(() => page.selectOption(testId('pivot-filters-currency'), 'USD'));
  await page.waitForSelector(testId('pivot-banner'), { state: 'detached' });

  step = 'Budget view, BASELINE: a revision is started, its draft is typed and pasted, one undo takes the paste back';
  await command('baseline versions', 'budget.versions');
  await page.waitForSelector(testId('versions-manager'));
  await page.click(testId('versions-start-open'));
  await page.waitForSelector(testId('versions-start'));
  await shows(testId('versions-start'), 'This project has no baseline yet.');
  await page.click(testId('versions-start-ok'));
  await page.waitForSelector(testId('versions-start'), { state: 'detached' });
  await shows(testId('dialog-message'), 'Baseline v1 opened as a draft');
  await page.click(`${testId('dialog-message')} button`);
  await page.waitForSelector(testId('dialog-message'), { state: 'detached' });
  await page.click(`${testId('versions-manager')} button:has-text("Close")`);
  await page.waitForSelector(testId('versions-manager'), { state: 'detached' });
  await layout('Baseline');
  await shows(testId('pivot-notice'), 'BASELINE amounts are typed in the open revision only');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '450.00');
  await typeAt('CR / CRAM Created', 'Mar 2027', '500');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '500.00');
  await page.evaluate(() => navigator.clipboard.writeText('10\t20'));
  await page.click(await at('CR / CRAM Created', 'Apr 2027'));
  await page.click(await at('CR / CRAM Created', 'May 2027'), { modifiers: ['Shift'] });
  await page.keyboard.press('Control+V');
  await shows(await at('CR / CRAM Created', 'Apr 2027'), '10.00');
  await shows(await at('CR / CRAM Created', 'May 2027'), '20.00');
  await page.keyboard.press('Control+Z');
  await shows(await at('CR / CRAM Created', 'Apr 2027'), '100.00');
  await shows(await at('CR / CRAM Created', 'May 2027'), '200.00');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '500.00');
  // The forecast kept its own months: the baseline is another scenario.
  await layout('Forecast');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), '450.00');

  step = 'the cost of the activity followed the months typed in the Budget; the Budget remembers its filters for the project';
  await page.evaluate((hash) => { location.hash = hash; }, projectHash);
  await page.waitForSelector(MATRIX);
  await mode('Forecasted Cost');
  await shows(cell(0, TYPE), '350.00');
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  await shows(testId('pivot-summary'), `Period: ${CLOSED} to Jun 2027`);

  step = 'purchase orders and project events have their record screens';
  for (const entity of ['purchaseOrder', 'projectEvent']) {
    await page.evaluate((key) => { location.hash = `#/settings/records/${key}`; }, entity);
    await page.waitForSelector(testId(`grid-${entity}`));
    await page.click(testId('records-add'));
    await page.waitForSelector(testId(`form-${entity}`));
    if (process.env.SMOKE_FIELDS) console.log(entity, await page.$$eval(`${testId(`form-${entity}`)} [id^="form-"]`, (nodes) => nodes.map((node) => node.id)));
    await page.click(testId('form-cancel'));
    await page.waitForSelector(testId(`form-${entity}`), { state: 'detached' });
  }

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  await context.close();

  await planVersions({ browser, url, problems, today: TODAY, step: (name) => { step = name; }, front: (next) => { page = next; } });

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:budget: OK - generic: the versions of the plan (draft copied from the forecast, approved, undone); currency added, cost typed, manual spread, locked cell offering the Spread window, entry saved, month closed; Budget view: forecast typed and pasted back to the cost, drill-down, actual undone, closed month corrected with a reason, converted view read-only, baseline draft typed and pasted.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:budget: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
