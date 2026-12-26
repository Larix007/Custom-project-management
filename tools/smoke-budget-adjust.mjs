// End-to-end smoke test of the adjustments and of the baseline versions on the
// Tracker pack, on the built single file. In the Budget view: a FORECAST total
// typed opens its window (type under ALL, reason) and writes the ADJUSTMENT
// line; the cost of the activity changed afterwards leaves the adjustment off
// its total: the notice says it, the list of the adjustments recalculates it
// in one click; an ACTUAL total typed records its difference under "Unknown
// PN Level". Then the versions of the baseline: a revision started from the
// forecast, approved, read, a second one approved, and the two compared.
// Run after a build: npm run build && node tools/smoke-budget-adjust.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { showEveryType } from './smoke-kit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:budget-adjust: dist/jalons.html is missing. Run "npm run build" first.');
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
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });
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

  step = 'a Forecasted Cost on the activity, an ACTUAL of the current month';
  await mode('Forecasted Cost');
  await type(0, TYPE, '1000');
  await shows(cell(0, TYPE), '000.00');
  const today = new Date();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  await command('Add Entry', 'budget.entry');
  const offered = await page.waitForSelector(testId('dialog-question'), { timeout: 1500 }).then(() => true, () => false);
  if (offered) await answer('no');
  await page.waitForSelector(testId('budget-entry'));
  await page.selectOption(testId('budget-entry-type'), 'MANAGED');
  await page.selectOption(testId('budget-entry-category'), 'TOOLING');
  await page.fill(testId('budget-entry-month'), month);
  await page.fill(testId('budget-entry-amount'), '120.50');
  await page.click(testId('budget-entry-save'));
  await page.waitForSelector(testId('budget-entry'), { state: 'detached' });

  step = 'the Budget view on the months of the forecast';
  const PIVOT = testId('grid-pivot');
  const NOW = `${new Date(today.getFullYear(), today.getMonth(), 1).toLocaleString('en-US', { month: 'short' })} ${today.getFullYear()}`;
  const pcell = (row, column) => `${PIVOT} tbody td[data-r="${row}"][data-column="${column}"]`;
  const columnOf = async (header) => {
    const found = await page.$$eval(`${PIVOT} thead th`, (nodes, wanted) => nodes.find((node) => node.textContent.trim() === wanted)?.getAttribute('data-column') ?? null, header);
    if (!found) throw new Error(`no column "${header}" in the Budget view`);
    return found;
  };
  const labels = () => page.$$eval(`${PIVOT} tbody tr`, (nodes) => nodes.map((node) => (node.querySelector('td[data-column="label"] .pivot-label__text')?.textContent ?? '').trim()));
  const rowOf = async (label, nth = 0) => {
    const found = await page.$$eval(`${PIVOT} tbody tr`, (nodes, wanted) => nodes
      .filter((node) => (node.querySelector('td[data-column="label"] .pivot-label__text')?.textContent ?? '').trim() === wanted)
      .map((node) => node.querySelector('td[data-r]')?.getAttribute('data-r') ?? null), label);
    if (found[nth] == null) throw new Error(`no row "${label}" in the Budget view (rows: ${(await labels()).join(' | ')})`);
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
  const base = projectHash.split('/').slice(0, 3).join('/');
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  await page.click(testId('pivot-filters-open'));
  await page.waitForSelector(testId('pivot-filters'));
  await page.fill(testId('pivot-filters-start'), month < '2027-01' ? month : '2027-01');
  await page.fill(testId('pivot-filters-end'), month > '2027-06' ? month : '2027-06');
  await page.check(testId('pivot-filters-total'));
  await page.click(testId('pivot-filters-apply'));
  await page.waitForSelector(testId('pivot-filters'), { state: 'detached' });
  await shows(`${PIVOT} thead`, 'Mar 2027');
  const TOTAL = (await labels())[0];
  const before = (await page.innerText(await at('CR / CRAM Created', 'Mar 2027'))).trim();

  step = 'FORECAST: a total typed opens its window; under ALL the type is chosen; the reason is required';
  await typeAt(TOTAL, 'Mar 2027', '5000');
  await page.waitForSelector(testId('adjust-ask'));
  await shows(testId('adjust-ask'), 'Forecast Total - Mar 2027');
  await page.click(testId('adjust-ask-save'));
  await page.waitForSelector(testId('dialog-message'));
  await page.click(`${testId('dialog-message')} button`);
  await page.waitForSelector(testId('dialog-message'), { state: 'detached' });
  await page.fill('#adjust-reason', 'Quote received');
  await page.click(testId('adjust-ask-save'));
  await page.waitForSelector(testId('adjust-ask'), { state: 'detached' });
  await shows(await at(TOTAL, 'Mar 2027'), '000.00');
  await shows(await at('ADJUSTMENT', 'Mar 2027'), '.');
  await shows(await at('CR / CRAM Created', 'Mar 2027'), before);

  step = 'one undo takes the adjustment back; redo brings it again';
  await page.keyboard.press('Control+Z');
  await page.waitForFunction(([grid]) => ![...document.querySelectorAll(`${grid} tbody .pivot-label__text`)].some((node) => node.textContent.trim() === 'ADJUSTMENT'), [PIVOT]);
  await page.keyboard.press('Control+Y');
  await shows(await at(TOTAL, 'Mar 2027'), '000.00');

  step = 'a double click on the month of the ADJUSTMENT line, last beside the PN Levels, opens the window of the adjustment';
  const adjustmentRows = (await labels()).filter((label) => label === 'ADJUSTMENT').length;
  await page.dblclick(await at('ADJUSTMENT', 'Mar 2027', adjustmentRows - 1));
  await page.waitForSelector(testId('adjust-edit'));
  await shows(testId('adjust-edit'), 'Adjustment - MANAGED - Mar 2027');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('adjust-edit'), { state: 'detached' });
  if ((await labels()).at(-1) !== 'ADJUSTMENT') throw new Error(`the ADJUSTMENT line is not the last row (rows: ${(await labels()).join(' | ')})`);

  step = 'the cost of the activity changed afterwards: the adjustment is off its total, the notice says it, the list recalculates it';
  await page.evaluate((hash) => { location.hash = hash; }, projectHash);
  await page.waitForSelector(MATRIX);
  await mode('Forecasted Cost');
  await type(0, TYPE, '2000');
  await shows(cell(0, TYPE), '000.00');
  await page.evaluate((hash) => { location.hash = hash; }, `${base}/budget`);
  await page.waitForSelector(PIVOT);
  await shows(await at('CR / CRAM Created', 'Total'), '2 000.00');
  await shows(testId('pivot-notice'), 'ADJUSTMENT OFF TARGET: Mar 2027');
  await command('Adjustments', 'budget.adjustments');
  await page.waitForSelector(testId('adjust-list'));
  await shows(testId('adjust-notice'), 'ADJUSTMENT OFF TARGET');
  await shows(testId('adjust-table'), '5,000.00');
  await page.click(testId('adjust-recalculate'));
  await shows(testId('adjust-drift'), 'on target');
  await page.click(`${testId('adjust-list')} button:has-text("Close")`);
  await page.waitForSelector(testId('adjust-list'), { state: 'detached' });
  await shows(await at(TOTAL, 'Mar 2027'), '000.00');
  await page.waitForFunction(([notice]) => !(document.querySelector(notice)?.textContent ?? '').includes('OFF TARGET'), [testId('pivot-notice')]);

  step = 'ACTUAL: the total typed records its difference under "Unknown PN Level"';
  await layout('Actual');
  await shows(await at('TOOLING', NOW), '120.50');
  await typeAt(TOTAL, NOW, '200');
  await page.waitForSelector(testId('adjust-ask'));
  await shows(testId('adjust-ask'), `Adjust a Subtotal - ${NOW}`);
  await shows(testId('adjust-ask'), 'Its Adjustment line holds the difference, 79.50 USD.');
  await page.fill('#adjust-reason', 'Accrual');
  await page.click(testId('adjust-ask-save'));
  await page.waitForSelector(testId('adjust-ask'), { state: 'detached' });
  await shows(await at(TOTAL, NOW), '200.00');
  await shows(await at('Unknown PN Level', NOW), '79.50');
  await shows(await at('TOOLING', NOW), '120.50');

  step = 'the versions of the baseline: a revision started from the forecast, approved';
  await layout('Forecast');
  await command('baseline versions', 'budget.versions');
  await page.waitForSelector(testId('versions-manager'));
  const message = async (wanted) => {
    await shows(testId('dialog-message'), wanted);
    await page.click(`${testId('dialog-message')} button`);
    await page.waitForSelector(testId('dialog-message'), { state: 'detached' });
  };
  await page.click(testId('versions-start-open'));
  await page.waitForSelector(testId('versions-start'));
  await page.click(testId('versions-start-ok'));
  await page.waitForSelector(testId('versions-start'), { state: 'detached' });
  await message('Baseline v1 opened as a draft');
  await shows(testId('versions-table'), 'DRAFT');
  await page.click(testId('versions-apply-open'));
  await page.waitForSelector(testId('versions-apply'));
  await page.fill('#versions-approver', 'J. Smith');
  await page.fill('#versions-reference', 'ECR-12');
  await page.click(testId('versions-apply-ok'));
  await page.waitForSelector(testId('versions-apply'), { state: 'detached' });
  await shows(testId('versions-table'), 'CURRENT');
  await shows(testId('versions-table'), 'J. Smith');

  step = 'a version is read, without a cell to type';
  await page.click(testId('versions-view'));
  await page.waitForSelector(testId('versions-view-dialog'));
  await shows(testId('versions-view-dialog'), '000.00');
  await page.click(`${testId('versions-view-dialog')} button:has-text("Close")`);
  await page.waitForSelector(testId('versions-view-dialog'), { state: 'detached' });

  step = 'a second revision typed in its draft, approved; the two versions compared';
  await page.waitForSelector(testId('versions-manager'));
  await page.click(testId('versions-start-open'));
  await page.waitForSelector(testId('versions-start'));
  await page.click(testId('versions-start-ok'));
  await page.waitForSelector(testId('versions-start'), { state: 'detached' });
  await message('Baseline v2 opened as a draft');
  await page.click(testId('versions-apply-open'));
  await page.waitForSelector(testId('versions-apply'));
  await page.fill('#versions-approver', 'J. Smith');
  await page.click(testId('versions-apply-ok'));
  await page.waitForSelector(testId('versions-apply'), { state: 'detached' });
  await shows(testId('versions-table'), 'SUPERSEDED');
  await page.click(testId('versions-compare-open'));
  await page.waitForSelector(testId('versions-compare'));
  await shows(testId('versions-compare'), 'v1');
  await shows(testId('versions-compare'), 'v2');
  await page.click(`${testId('versions-compare')} button:has-text("Close")`);
  await page.waitForSelector(testId('versions-compare'), { state: 'detached' });

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:budget-adjust: OK - forecast total typed with its type and reason, undone and redone, its ADJUSTMENT line last and opened by a double click, off target after the cost changed, recalculated from the list; actual total recorded under the group of the totals; baseline started, approved, read, revised and compared.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:budget-adjust: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
