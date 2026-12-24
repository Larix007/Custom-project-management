// End-to-end check of the data model screens of the Tracker pack on the built single file: the three
// pages of the project form, the three steps of the batch wizard, the Budget section of the activity form (gap, months, not dated,
// Spread..., Open Budget), the Dependencies window, a purchase order shown with its lines under its
// form, the "NUMBER - Name" labels of the lists of choices, and the export of the data for reporting.
// Run after a build: npm run build && node tools/smoke-data.mjs. SMOKE_SHOT=<file> keeps a screenshot on failure.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:data: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const MATRIX = testId('matrix-line');
const GRID = testId('grid-matrix-line');
const TYPE = 't:LAUNCH_LINK_CR';

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  // The clock is fixed: the forecast of January and February 2027 is the past.
  await page.clock.install({ time: new Date('2027-03-15T10:00:00') });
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
  const go = async (hash, wanted) => {
    await page.evaluate((to) => { location.hash = to; }, hash);
    await page.waitForSelector(wanted);
  };
  const mode = async (label) => {
    const radio = `${MATRIX} [role="radiogroup"] [role="radio"]:has-text("${label}")`;
    await page.click(radio);
    await page.waitForSelector(`${radio}[aria-checked="true"]`);
  };

  step = 'the project form of the Tracker has its three pages: General, Finance, Comments & References';
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.waitForSelector(testId('form-project'));
  const pages = await page.$$eval(`${testId('form-project')} legend`, (nodes) => nodes.map((node) => node.textContent.trim()));
  if (pages.join(' | ') !== 'General | Finance | Comments & References') throw new Error(`pages of the project form: ${pages.join(' | ')}`);
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = await page.evaluate(() => location.hash);

  step = 'a part, a PN Level and a dated activity with a cost';
  await go('#/settings/records/part', testId('grid-part'));
  await page.click(testId('records-add'));
  await page.fill('#form-part-number', '0332417130');
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await go(projectHash, MATRIX);
  await page.click(testId('matrix-add-line'));
  await page.waitForSelector(testId('form-transition'));
  await page.click('#form-transition-part');
  await page.click('[role="option"]:has-text("0332417130")');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-transition'), { state: 'detached' });
  await type(0, TYPE, '2027-06-30');
  await shows(cell(0, TYPE), '2027-06-30');
  await mode('Forecasted Cost');
  await type(0, TYPE, '1200');
  await shows(cell(0, TYPE), '200.00');

  step = 'Add Parts Activities in three steps: PN Levels, types and common values, review';
  await page.click(`${GRID} thead th[data-column="t:DEV_NRE"]`, { button: 'right' });
  await page.click('[role="menuitem"]:has-text("Add")');
  await page.waitForSelector(testId('matrix-batch'));
  await page.waitForSelector(testId('batch-step-2'));
  await page.click(testId('batch-back'));
  await page.waitForSelector(`${testId('batch-lines')} input:checked`);
  await page.click(testId('batch-next'));
  await page.fill(testId('batch-end'), 'not a date');
  await shows(testId('batch-problem'), 'Forecasted Completion Date is not a valid date.');
  await page.fill(testId('batch-end'), '2027-09-30');
  await page.click(testId('batch-next'));
  await page.waitForSelector(testId('batch-step-3'));
  await shows(testId('batch-summary'), '1 to create');
  await page.click(testId('batch-create'));
  await page.waitForSelector(testId('matrix-batch'), { state: 'detached' });
  await mode('Dates');
  await shows(cell(0, 't:DEV_NRE'), '2027-09-30');
  await mode('Forecasted Cost');

  step = 'the Dependencies window of the cell: heading, links before and after (read-only)';
  await page.click(cell(0, TYPE), { button: 'right' });
  await page.click('[role="menuitem"][data-command="work.predecessors"]');
  await page.waitForSelector(testId('dialog-report'));
  const dependencies = await page.inputValue(`${testId('dialog-report')} textarea`);
  for (const wanted of ['due 2027-06-30', 'Before (', 'After (']) if (!dependencies.includes(wanted)) throw new Error(`"${wanted}" is missing in the Dependencies window: ${dependencies}`);
  await page.click(`${testId('dialog-report')} button:has-text("OK")`);
  await page.waitForSelector(testId('dialog-report'), { state: 'detached' });

  step = 'the Budget section of the activity form: cost, gap, months, not dated; Spread... only in Manual';
  await go('#/settings/records/activity', testId('grid-activity'));
  await page.hover(`${testId('grid-activity')} tbody tr[data-row-id]`);
  await page.click(`${testId('grid-activity')} tbody tr[data-row-id] ${testId('row-open')}`);
  await page.waitForSelector(testId('drawer'));
  await page.click(`${testId('drawer')} [role="tab"]:text-is("Budget")`);
  await page.waitForSelector(testId('item-budget-panel'));
  await shows(testId('item-budget-cost'), '1,200.00 USD');
  await shows(testId('item-budget-months'), '1,200.00 USD');
  await shows(testId('item-budget-notDated'), '0.00 USD');
  await shows(testId('item-budget-gap'), '--');
  if (!(await page.getAttribute(testId('item-budget-spread'), 'aria-disabled'))) throw new Error('Spread... is offered though the spread is not manual');

  step = 'Open Budget shows the budget of the project of the activity';
  await page.click(testId('item-budget-open'));
  await page.waitForSelector(testId('grid-pivot'));
  if (!(await page.evaluate(() => location.hash)).includes('budget')) throw new Error('Open Budget did not open the budget view');

  step = 'a purchase order: the project reads "NUMBER - Name" in its list; its lines are under its form';
  await go('#/settings/records/supplier', testId('grid-supplier'));
  await page.click(testId('records-add'));
  await page.fill('#form-supplier-number', 'S-200');
  await page.fill('#form-supplier-name', 'Acme');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-supplier')} tbody tr[data-row-id] >> text=S-200`);
  await go('#/settings/records/purchaseOrder', testId('grid-purchaseOrder'));
  await page.click(testId('records-add'));
  await page.waitForSelector(testId('form-purchaseOrder'));
  await page.fill('#form-purchaseOrder-number', 'PO-1');
  await page.click('#form-purchaseOrder-project');
  await page.click('[role="option"]:has-text("P-100 - Alpha")');
  await page.click('#form-purchaseOrder-supplier');
  await page.click('[role="option"]:has-text("S-200 - Acme")');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-purchaseOrder'), { state: 'detached' });
  await page.hover(`${testId('grid-purchaseOrder')} tbody tr[data-row-id]`);
  await page.click(`${testId('grid-purchaseOrder')} tbody tr[data-row-id] ${testId('row-open')}`);
  await page.waitForSelector(testId('record-detail'));
  await shows(testId('record-detail'), 'PO Lines (0)');
  await page.waitForSelector(`${testId('record-detail')} ${testId('children-poLine')}`);
  await page.keyboard.press('Escape');

  step = 'the data exported for reporting: one file, the tables in loading order';
  await go('#/settings', testId('export-data'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(testId('export-data'))]);
  if (!download.suggestedFilename().endsWith(' data.json')) throw new Error(`name of the data file: ${download.suggestedFilename()}`);
  const extract = JSON.parse(readFileSync(await download.path(), 'utf8'));
  if (extract.format !== 'jalons-data' || extract.mode !== 'snapshot') throw new Error(`format of the data file: ${extract.format} / ${extract.mode}`);
  const names = extract.tables.map((table) => table.name);
  for (const name of ['tb_projects', 'tb_transition', 'tb_activities', 'tb_purchase_orders']) if (!names.includes(name)) throw new Error(`table missing in the data file: ${name}`);
  if (names.indexOf('tb_projects') > names.indexOf('tb_activities')) throw new Error('the tables of the data file are not in loading order');
  const activities = extract.tables.find((table) => table.name === 'tb_activities');
  if (activities.rows.length !== 2) throw new Error(`rows of tb_activities in the data file: ${activities.rows.length}`);

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:data: OK - project form in three pages, batch wizard in three steps, Dependencies window, Budget section of the activity form, Open Budget, purchase order with its lines under its form, "NUMBER - Name" choices, data exported for reporting.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:data: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
