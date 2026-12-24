// End-to-end smoke test of the matrix views on the Tracker pack, on the built
// single file: a project and two PN Levels are created; dates typed in the
// PN Level Schedule create activities; the modes show the same cells another
// way; a block is pasted; Mass Update changes two activities at once after its
// confirmation; a view keeps the mode and the hidden stage; undo takes a
// gesture back. Run after a build: npm run build && node tools/smoke-matrix.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:matrix: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const MATRIX = testId('matrix-line');
const GRID = testId('grid-matrix-line');
const NOTICE = `${MATRIX} ${testId('grid-notice')}`;
const switcher = `${MATRIX} ${testId('view-switcher')}`;
const menuItem = (id) => `[role="menuitem"][data-command="${id}"]`;
// The first two activity types of the PN Levels, side by side in the delivered order.
const TYPES = ['t:LAUNCH_LINK_CR', 't:LAUNCH_5012_APPROVAL'];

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
  page.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  const cell = (row, column) => `${GRID} tbody td[data-r="${row}"][data-column="${column}"]`;
  const text = async (row, column) => (await page.innerText(cell(row, column))).replace(/\s+/g, ' ').trim();
  const shows = (row, column, wanted) => page.waitForFunction(
    ({ selector, wanted: value }) => (document.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim().includes(value) && (value !== '' || (document.querySelector(selector)?.textContent ?? '').trim() === ''),
    { selector: cell(row, column), wanted },
  );
  const type = async (row, column, value) => {
    await page.click(cell(row, column));
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');
  };
  const mode = async (label) => {
    const radio = `${MATRIX} [role="radiogroup"] [role="radio"]:has-text("${label}")`;
    await page.click(radio);
    await page.waitForSelector(`${radio}[aria-checked="true"]`);
  };
  const info = async () => (await page.innerText(testId('matrix-info'))).trim();
  const attribute = (selector, name, value) => page.waitForFunction(
    ({ selector: at, name: attr, value: wanted }) => document.querySelector(at)?.getAttribute(attr) === wanted, { selector, name, value },
  );
  const choose = async (field, label) => {
    await page.click(`#${field}`);
    await page.click(`[role="option"]:has-text("${label}")`);
  };

  step = 'first run on the Tracker pack, a project';
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = await page.evaluate(() => location.hash);

  step = 'two parts, then two PN Levels from the PN Level Schedule';
  await page.evaluate(() => { location.hash = '#/settings/records/part'; });
  for (const [number, name] of [['0332417130', 'Bracket'], ['0332417131', 'Housing']]) {
    await page.click(testId('records-add'));
    await page.fill('#form-part-number', number);
    await page.fill('#form-part-description', name);
    await page.click(testId('form-submit'));
    await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=${number}`);
  }
  await page.evaluate((hash) => { location.hash = hash; }, projectHash);
  await page.waitForSelector(MATRIX);
  for (const number of ['0332417130', '0332417131']) {
    await page.click(testId('matrix-add-line'));
    await page.waitForSelector(testId('form-transition'));
    await choose('form-transition-part', number);
    await page.click(testId('form-submit'));
    await page.waitForSelector(testId('form-transition'), { state: 'detached' });
  }
  await page.waitForFunction((selector) => document.querySelectorAll(`${selector} tbody tr[data-row-id]`).length === 2, GRID);
  if (!(await text(0, 'f:PART')).includes('0332417130') || !(await text(0, 'f:PDESC')).includes('Bracket')) throw new Error(`the row of the first PN Level reads "${await text(0, 'f:PART')}" / "${await text(0, 'f:PDESC')}"`);
  if (!(await text(0, 'f:PN')).includes('P-100')) throw new Error('the project number is not shown on the row of its PN Level');

  step = 'a date typed in an empty cell creates the activity; a fixed column of the PN Level is typed in place';
  await type(0, TYPES[0], '2027-03-15');
  await shows(0, TYPES[0], '2027-03-15');
  await type(0, 'f:T.NNPO', 'NNPO-7');
  await shows(0, 'f:T.NNPO', 'NNPO-7');

  step = 'a column of the project is read-only here: the refusal says where it is edited';
  await page.click(cell(0, 'f:PN'));
  await page.keyboard.type('P');
  await page.waitForFunction((selector) => /is read-only in the Schedule\. Nothing was changed\. Edit it in the project's form/.test(document.querySelector(selector)?.textContent ?? ''), NOTICE);
  await page.click(`${NOTICE} button`);
  if (!(await text(0, 'f:PN')).includes('P-100')) throw new Error('a read-only column was written');

  step = 'the modes show the same activity another way';
  await mode('Next Deadline');
  await shows(0, TYPES[0], '2027-03-15');
  await mode('Lead Time');
  if (!/^\d+$/.test(await text(0, TYPES[0]))) throw new Error(`the Lead Time mode shows "${await text(0, TYPES[0])}"`);
  await mode('Comments');
  await type(0, TYPES[0], 'Tooling ordered');
  await shows(0, TYPES[0], 'Tooling ordered');
  await mode('Dates');
  await shows(0, TYPES[0], '2027-03-15');

  step = 'a block of dates is pasted: one gesture, three activities created, one changed';
  await page.evaluate((plain) => navigator.clipboard.writeText(plain), '2027-04-01\t2027-04-20\n2027-05-02\t2027-05-21');
  await page.click(cell(0, TYPES[0]));
  await page.keyboard.press('Control+V');
  await shows(1, TYPES[1], '2027-05-21');
  for (const [row, column, wanted] of [[0, TYPES[0], '2027-04-01'], [0, TYPES[1], '2027-04-20'], [1, TYPES[0], '2027-05-02']]) await shows(row, column, wanted);

  step = 'Mass Update: two activities, their status, after the confirmation';
  await page.click(cell(0, TYPES[1]));
  await page.click(cell(1, TYPES[1]), { modifiers: ['Shift'] });
  await page.click(testId('matrix-mass-open'));
  await page.waitForSelector(testId('matrix-mass'));
  if (!(await page.innerText(testId('mass-head'))).includes('2 activities selected')) throw new Error(`Mass Update is headed "${await page.innerText(testId('mass-head'))}"`);
  await page.click(testId('mass-apply'));
  await page.waitForSelector(testId('mass-problem'));
  await page.check(`${testId('matrix-mass')} [data-tick="A.STAT"]`);
  await page.selectOption(`${testId('matrix-mass')} [data-field="A.STAT"]`, 'COMPLETED');
  await page.click(testId('mass-apply'));
  await page.waitForSelector(testId('dialog-question'));
  if (!(await page.innerText(testId('dialog-question'))).includes('Update 2 activities?')) throw new Error(`the confirmation reads "${await page.innerText(testId('dialog-question'))}"`);
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await shows(0, TYPES[1], 'Completed');
  await shows(1, TYPES[1], 'Completed');

  step = 'undo takes the mass update back, as one gesture';
  await page.click(testId('undo'));
  await shows(0, TYPES[1], '2027-04-20');
  await shows(1, TYPES[1], '2027-05-21');

  step = 'a saved view keeps the mode and the hidden stage';
  await mode('Lead Time');
  await page.click(testId('matrix-stages'));
  await page.click('[role="menuitem"]:has-text("Substantiation")');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.includes('Substantiation'), testId('matrix-info'));
  await attribute(switcher, 'data-modified', 'true');
  await page.click(`${switcher} ${testId('view-menu')}`);
  await page.click(menuItem('saveAs'));
  await page.fill('#view-name', 'Lead times');
  await page.click(testId('view-save-as-ok'));
  await attribute(switcher, 'data-view', 'Lead times');
  await page.click(`${switcher} ${testId('view-menu')}`);
  await page.click('[role="menuitem"][data-command^="apply:"]:has-text("Standard")');
  await attribute(switcher, 'data-view', 'Standard');
  await shows(0, TYPES[0], '2027-04-01');
  if ((await info()).includes('Substantiation')) throw new Error(`the delivered view still hides a stage: ${await info()}`);
  await page.click(`${switcher} ${testId('view-menu')}`);
  await page.click('[role="menuitem"][data-command^="apply:"]:has-text("Lead times")');
  await attribute(switcher, 'data-view', 'Lead times');
  await page.waitForFunction((selector) => /Lead Time/.test(document.querySelector(selector)?.textContent ?? '') && /Substantiation/.test(document.querySelector(selector)?.textContent ?? ''), testId('matrix-info'));

  step = 'the Project Schedule shows the project on one row, its current step computed';
  await page.click('[role="tab"]:has-text("Project Schedule")');
  await page.waitForSelector(testId('matrix-project'));
  await page.waitForFunction((selector) => document.querySelectorAll(`${selector} tbody tr[data-row-id]`).length === 1, testId('grid-matrix-project'));

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:matrix: OK - project, PN Levels, typed dates, modes, pasted block, mass update, undo, saved view.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:matrix: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
