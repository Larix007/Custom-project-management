// End-to-end smoke test of the variance report on the Tracker pack ("Budget
// Variance"), on the built single file: the report of a project with its
// sections on the shared grid; its filters changed in one gesture and undone
// in one; a month commented by a project event begun for the reader, then
// counted beside the month and listed in the journal; the charts and their
// readout; the export, the printed sheet, the way back to the view the reader
// came from, and a widget on the dashboard of the project. Run after a build:
// npm run build && node tools/smoke-variance.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { showEveryType } from './smoke-kit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:variance: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const MATRIX = testId('matrix-line');
const GRID = testId('grid-matrix-line');
const TYPE = 't:LAUNCH_LINK_CR';
const VIEW = testId('variance-view');
const INFO = testId('variance-info');
const section = (id) => testId(`variance-grid-${id}`);

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  const cell = (row, column) => `${GRID} tbody td[data-r="${row}"][data-column="${column}"]`;
  const shows = (selector, wanted) => page.waitForFunction(
    ([at, value]) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(value), [selector, wanted],
  ).catch(async () => { throw new Error(`expected "${wanted}" in ${selector}, found "${await page.innerText(selector).catch(() => '(nothing)')}"`); });
  const hides = (selector, unwanted) => page.waitForFunction(
    ([at, value]) => !(document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(value), [selector, unwanted],
  ).catch(() => { throw new Error(`"${unwanted}" is still in ${selector}`); });
  // A row found by its text (a Playwright selector): it holds this other text too.
  const rowShows = (selector, wanted) => page.locator(selector, { hasText: wanted }).first().waitFor();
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
  const today = new Date();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const monthName = `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][today.getMonth()]} ${today.getFullYear()}`;
  const monthRow = `${section('monthly')} tbody tr[data-row-id]:has-text("${monthName}")`;

  step = 'first run on the Tracker pack: a project, a part, a PN Level, an activity with a cost, an actual';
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
  await mode('Forecasted Cost');
  await type(0, TYPE, '1000');
  await shows(cell(0, TYPE), '000.00');
  await command('Add Entry', 'budget.entry');
  // From the 20th the previous month is offered for closing, once per session: not now.
  const offered = await page.waitForSelector(testId('dialog-question'), { timeout: 1500 }).then(() => true, () => false);
  if (offered) await answer('no');
  await page.waitForSelector(testId('budget-entry'));
  await page.selectOption(testId('budget-entry-type'), 'MANAGED');
  await page.selectOption(testId('budget-entry-category'), 'TOOLING');
  await page.fill(testId('budget-entry-month'), month);
  await page.fill(testId('budget-entry-amount'), '120.50');
  await page.click(testId('budget-entry-save'));
  await page.waitForSelector(testId('budget-entry'), { state: 'detached' });

  step = 'the report opens from the palette: its information line and its six sections on the grid';
  await command('Budget Variance', 'variance.open');
  await page.waitForSelector(VIEW);
  await shows(INFO, 'Project P-100');
  await shows(INFO, 'reference: no baseline version on record');
  await shows(INFO, 'project total: hidden');
  await shows(INFO, 'red gap: Forecast - Actual over 30');
  await shows(INFO, '000.00 or 10% of the forecast: no month');
  for (const id of ['lines', 'indicators', 'commitments', 'earned', 'orders', 'monthly']) await page.waitForSelector(section(id));
  await shows(section('lines'), 'P/N 0332417130');
  await shows(section('lines'), '000.00');
  await shows(section('lines'), 'Estimate at Completion (EAC)');
  await shows(section('orders'), 'No purchase order on this project.');
  await shows(section('orders'), 'Actuals with no purchase order');
  await shows(testId('variance-section-indicators'), 'No baseline version: Budget (BAC) is 0, so VAC shows the whole EAC as an overrun.');
  await rowShows(monthRow, '120.50');

  step = 'the filters: a status month that does not read is refused beside its field';
  await page.click(testId('variance-filters-open'));
  await page.waitForSelector(testId('variance-filters'));
  await page.fill('#variance-filter-month', 'soon');
  await page.click(testId('variance-filters-apply'));
  await shows(testId('variance-filters'), 'type a month as yyyy-mm');

  step = 'the filters: two of them changed are one gesture, undone in one';
  await page.fill('#variance-filter-month', '2026/9');
  await page.check(testId('variance-filter-total'));
  await page.click(testId('variance-filters-apply'));
  await page.waitForSelector(testId('variance-filters'), { state: 'detached' });
  await shows(INFO, 'project total: shown');
  await shows(INFO, 'status month: Sep 2026');
  await shows(section('lines'), 'PROJECT TOTAL');
  await page.keyboard.press('Control+z');
  await shows(INFO, 'project total: hidden');
  await hides(INFO, 'status month: Sep 2026');
  await hides(section('lines'), 'PROJECT TOTAL');

  step = 'a month without an event is commented: the event of the project is begun for the reader';
  await page.dblclick(`${monthRow} td:nth-child(2)`);
  await page.waitForSelector(testId('form-projectEvent'));
  const begun = await page.inputValue('#form-projectEvent-description');
  if (begun !== `Variance of ${monthName}: `) throw new Error(`the comment begins with "${begun}"`);
  // V-134, R-SCH-74: the first words left alone describe nothing.
  await page.press('#form-projectEvent-description', 'Control+Enter');
  await shows(testId('form-errors'), 'Describe the event.');
  await page.fill('#form-projectEvent-description', `Variance of ${monthName}: tooling invoiced early`);
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-projectEvent'), { state: 'detached' });
  await rowShows(monthRow, '1 event');

  step = 'the month now opens its events; the journal of the project lists them all';
  await page.dblclick(`${monthRow} td:nth-child(2)`);
  await page.waitForSelector(testId('variance-events'));
  await shows(testId('variance-events'), `Events of ${monthName}`);
  await shows(testId('variance-events-list'), 'tooling invoiced early');
  await page.click(testId('variance-events-all'));
  await page.waitForSelector(testId('variance-events-all'), { state: 'detached' });
  await shows(testId('variance-events-list'), 'tooling invoiced early');
  await page.click(`${testId('variance-events')} button:has-text("Close")`);
  await page.waitForSelector(testId('variance-events'), { state: 'detached' });

  step = 'the context menu of a row: what it can open, the filters, the copy';
  await page.click(`${section('lines')} tbody tr[data-row-id]:has-text("P/N 0332417130") td:nth-child(2)`, { button: 'right' });
  await page.waitForSelector('[role="menuitem"][data-command="line"]');
  await page.waitForSelector('[role="menuitem"][data-command="filters"]');
  await page.waitForSelector('[role="menuitem"][data-command="grid.copy"]');
  if (await page.locator('[role="menuitem"][data-command="order"]').count() !== 0) throw new Error('a row without an order offers to edit one');
  await page.click('[role="menuitem"][data-command="project"]');
  await page.waitForSelector(testId('form-project'));
  await page.click(testId('form-cancel'));
  await page.waitForSelector(testId('form-project'), { state: 'detached' });

  step = 'the charts: the variance by category with its readout and its figures';
  await page.waitForSelector(testId('variance-bars'));
  await page.hover(`${testId('variance-bars')} .variance-chart__bar >> nth=0`);
  await shows(testId('variance-bars-tip'), 'Variance at Completion (VAC)');
  await page.waitForSelector(testId('variance-curve'));
  await page.focus(`${testId('variance-curve')} svg`);
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector(testId('variance-curve-tip'));
  await page.click(testId('variance-charts-toggle'));
  await page.waitForSelector(testId('variance-charts'), { state: 'detached' });
  await page.click(testId('variance-charts-toggle'));
  await page.waitForSelector(testId('variance-charts'));

  step = 'the whole report is exported to a workbook';
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(testId('variance-export'))]);
  if (!download.suggestedFilename().endsWith('.xlsx')) throw new Error(`exported as ${download.suggestedFilename()}`);

  step = 'the printed sheet holds the whole report, and is removed afterwards';
  await page.evaluate(() => {
    window.print = () => {
      window.__printed = document.querySelector('.variance-print')?.textContent ?? '';
      window.__printing = document.documentElement.classList.contains('variance-printing');
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await page.click(testId('variance-print-open'));
  const printed = await page.evaluate(() => ({ text: window.__printed, on: window.__printing, left: document.querySelectorAll('.variance-print').length }));
  for (const wanted of ['Budget Variance', 'Project P-100', 'Cost indicators', 'Earned value', 'Committed vs invoiced', monthName, '1 event']) {
    if (!printed.text.includes(wanted)) throw new Error(`the printed sheet misses "${wanted}"`);
  }
  if (!printed.on || printed.left !== 0) throw new Error('the printed sheet is not set up then removed');

  step = 'the options of the report are edited in the application: a section hidden in one gesture, undone in one';
  await page.click(testId('variance-options-open'));
  await page.waitForSelector(testId('variance-options'));
  await page.click(testId('variance-options-show-indicators'));
  await page.click(testId('variance-options-column-lines-etc'));
  await page.click(testId('variance-options-save'));
  await page.waitForSelector(testId('variance-options'), { state: 'detached' });
  await page.waitForSelector(testId('variance-section-indicators'), { state: 'detached' });
  if ((await page.locator(testId('variance-section-lines')).innerText()).includes('Estimate to Complete (ETC)')) throw new Error('the column hidden in the options is still shown');
  await page.locator(testId('variance-section-lines')).click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await page.waitForSelector(testId('variance-section-indicators'));
  await shows(testId('variance-section-lines'), 'Estimate to Complete (ETC)');

  step = 'Back returns to the view the reader came from';
  await shows(testId('variance-back'), 'Back to PN Level Schedule');
  await page.click(testId('variance-back'));
  await page.waitForSelector(MATRIX);

  step = 'the dashboard of the project takes a widget of the report';
  await page.evaluate((hash) => { location.hash = `${hash}/overview`; }, projectHash);
  await page.waitForSelector(testId('dashboard-arrange'));
  await page.click(testId('dashboard-arrange'));
  await page.click(testId('dashboard-add'));
  await page.click('[role="menuitem"][data-command="variance.indicators"]');
  await shows(testId('variance-widget-indicators'), '% of EAC spent (AC / EAC)');
  await shows(testId('variance-widget-indicators'), '12.1%');

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:variance: OK - report opened, filters in one gesture, month commented, events listed, menu, charts, export, print, options, back, widget.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT, fullPage: false }).catch(() => undefined);
  console.error(`smoke:variance: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
