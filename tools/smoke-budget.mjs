// End-to-end smoke test of the budget on the Tracker pack, on the built single
// file: a currency is added in the Currencies window; a Forecasted Cost typed
// in the PN Level Schedule is spread by hand in the Spread window, after
// which its cell is locked and offers that window; an ACTUAL is saved from
// the entry form; the periods window closes a month. Run after a build:
// npm run build && node tools/smoke-budget.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:budget: dist/jalons.html is missing. Run "npm run build" first.');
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
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US' });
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
  await page.fill(testId('budget-spread-2027-03'), '400');
  await shows(testId('budget-spread-totals'), '706.93 USD');
  await page.click(testId('budget-spread-save'));
  await page.waitForSelector(testId('budget-spread'), { state: 'detached' });

  step = 'the cost of a manual spread is not typed in the cell: the cell offers the Spread window';
  await type(0, TYPE, '250');
  await shows(testId('dialog-question'), 'The spread of this activity is manual');
  await shows(testId('dialog-question'), 'Adjust the spread?');
  await answer('yes');
  await page.waitForSelector(testId('budget-spread'));
  await page.click(`${testId('budget-spread')} button:has-text("Cancel")`);
  await page.waitForSelector(testId('budget-spread'), { state: 'detached' });
  await shows(cell(0, TYPE), '000.00');

  step = 'the entry form: an ACTUAL of the current month';
  const today = new Date();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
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
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:budget: OK - currency added, cost typed, manual spread, locked cell offering the Spread window, entry saved, month closed.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:budget: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
