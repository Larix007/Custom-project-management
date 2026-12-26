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
import { showEveryType } from './smoke-kit.mjs';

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
  await showEveryType(page);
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

  // --- The windows of the Schedule, each one the generic record window as the Tracker pack describes it. ---
  const DRAWER = testId('drawer');
  const drawerTitle = (wanted) => page.waitForFunction(({ selector, wanted: value }) => (document.querySelector(`${selector} .drawer__title`)?.textContent ?? '').includes(value), { selector: DRAWER, wanted });
  const has = (selector, wanted) => page.waitForFunction(({ selector: target, wanted: value }) => [...document.querySelectorAll(target)].some((node) => (node.textContent ?? '').replace(/\s+/g, ' ').includes(value)), { selector, wanted });
  const cellMenu = async (row, column, id) => {
    await page.click(cell(row, column), { button: 'right' });
    await page.click(menuItem(id));
  };
  await page.click('[role="tab"]:has-text("PN Level Schedule")');
  await page.waitForSelector(MATRIX);
  await mode('Dates');

  step = 'F-SCH-16 F-SCH-17 the Tasks window of the activity of a cell: title, subtitle, columns; Add Task goes back to the list';
  await cellMenu(0, TYPES[0], 'window.tasks');
  await page.waitForSelector(`${DRAWER} ${testId('window-tasks')}`);
  await drawerTitle('Tasks - P-100 / 0332417130');
  await has(`${DRAWER} ${testId('window-tasks')}`, 'The checklist of the activity: the steps to clear before closing it.');
  for (const column of ['Title', 'Status', 'Forecast Date', 'Completed On', 'Comments']) await page.waitForSelector(`${DRAWER} ${testId('grid-task')} thead >> text=${column}`);
  await page.click(`${DRAWER} ${testId('records-add')}`);
  await page.waitForSelector(testId('form-task'));
  await drawerTitle('New Task');
  await page.fill('#form-task-title', 'Order the gauge');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${DRAWER} ${testId('window-tasks')} tbody tr[data-row-id] >> text=Order the gauge`);
  await has(testId('toast'), 'Task created.');

  step = 'F-SCH-18 Edit Task: the window is named, it leads back to the Tasks of its activity';
  await page.hover(`${DRAWER} ${testId('grid-task')} tbody tr[data-row-id]`);
  await page.click(`${DRAWER} ${testId('grid-task')} tbody tr[data-row-id] ${testId('row-open')}`);
  await page.waitForSelector(testId('form-task'));
  await drawerTitle('Edit Task');
  await has(testId('form-task'), 'Next follow-up');
  await page.click(testId('drawer-back'));
  await page.waitForSelector(`${DRAWER} ${testId('window-tasks')}`);

  step = 'F-SCH-13 F-SCH-15 C-SCH-59 the activity form: its frames, the Budget lines, the ECE line, its tasks';
  await page.click(`${DRAWER} [role="tab"]:has-text("Details")`);
  await page.waitForSelector(testId('form-activity'));
  await drawerTitle('Edit Activity');
  for (const frame of ['Activity', 'Schedule', 'Budget', 'Comments', 'Cancellation']) await page.waitForSelector(`${testId('form-activity')} fieldset[data-group="${frame}"]`);
  await has(`${testId('form-info-budget')} [data-info="gap"]`, '--');
  await has(testId('form-info-ece'), 'ECE: no row for this activity.');
  await has(testId('form-section-tasks'), 'Order the gauge');
  await page.waitForSelector(testId('form-action-budget.open'));
  if (!(await page.isDisabled('#form-activity-cancellationJustification').catch(() => true))) throw new Error('the Cancellation Justification is typed though the activity is not cancelled');

  step = 'F-SCH-14 the three dates follow each other while they are typed';
  const due = await page.inputValue('#form-activity-forecastedCompletionDate');
  const tenBefore = new Date(Date.parse(`${due}T00:00:00Z`) - 10 * 86400000).toISOString().slice(0, 10);
  await page.fill('#form-activity-leadTime', '10');
  await page.press('#form-activity-leadTime', 'Tab');
  await page.waitForFunction((wanted) => document.querySelector('#form-activity-startDate')?.value === wanted, tenBefore);
  if (await page.locator('#form-activity-type').isEnabled().catch(() => false)) throw new Error('the type of an existing activity can be changed in its form');
  await page.click(testId('form-submit'));
  await has(testId('toast'), 'Activity updated.');
  await page.click(testId('drawer-close'));
  await page.waitForSelector(DRAWER, { state: 'detached' });

  step = 'F-SCH-08 F-SCH-12 a new activity: from the cell it is "from Schedule" with its type locked; Add Project Activity opens a step of the project';
  const emptyColumn = await page.evaluate((selector) => [...document.querySelectorAll(`${selector} tbody td[data-r="1"][data-column^="t:"]`)].find((td) => td.textContent.trim() === '')?.getAttribute('data-column'), GRID);
  if (!emptyColumn) throw new Error('no empty activity cell on the second row');
  await cellMenu(1, emptyColumn, 'mx:createItem');
  await page.waitForSelector(testId('form-activity'));
  await drawerTitle('New Activity from Schedule');
  await page.click(testId('form-cancel'));
  await page.waitForSelector(DRAWER, { state: 'detached' });
  // R-SMX-86 (Smx_MenuSpec: Add Project Activity... X:PART, Add Parts Activities... X:PROJECT): each Schedule offers its own.
  await page.click(cell(0, TYPES[0]), { button: 'right' });
  await page.waitForSelector(menuItem('matrix.batch'));
  if (await page.locator(menuItem('work.addRootItem')).count() > 0) throw new Error('the menu of the PN Level Schedule offers Add Project Activity');
  await page.keyboard.press('Escape');
  await page.click('[role="tab"]:has-text("Project Schedule")');
  await page.waitForSelector(testId('matrix-project'));
  await page.click(`${testId('grid-matrix-project')} tbody td[data-r="0"][data-column^="f:"]`, { button: 'right' });
  await page.waitForSelector(menuItem('work.addRootItem'));
  if (await page.locator(menuItem('matrix.batch')).count() > 0) throw new Error('the menu of the Project Schedule offers Add Parts Activities');
  await page.click(menuItem('work.addRootItem'));
  await page.waitForSelector(testId('form-activity'));
  await drawerTitle('New Activity');
  await has(testId('form-section-tasks'), 'Tasks (available after save)');
  await page.click(testId('form-cancel'));
  await page.waitForSelector(DRAWER, { state: 'detached' });
  await page.click('[role="tab"]:has-text("PN Level Schedule")');
  await page.waitForSelector(MATRIX);

  step = 'F-SCH-26 F-SCH-30 F-SCH-31 the Suppliers window of the PN Level of the row, its Sourcing Line form';
  await cellMenu(0, TYPES[0], 'window.suppliers');
  await page.waitForSelector(`${DRAWER} ${testId('window-suppliers')}`);
  await drawerTitle('Suppliers - ');
  await has(`${DRAWER} ${testId('window-suppliers')}`, 'The suppliers of the PN Level, one row per supplier: each change is saved at once.');
  for (const column of ['Role', 'Supplier', 'USM/VSM']) await page.waitForSelector(`${DRAWER} ${testId('grid-sourcing')} thead >> text=${column}`);
  await page.click(`${DRAWER} ${testId('records-add')}`);
  await page.waitForSelector(testId('form-sourcing'));
  await drawerTitle('Sourcing Line');
  await page.click(testId('form-cancel'));

  step = 'F-SCH-25 C-SCH-39 C-SCH-40 the PN Level form: General and PN Level Fields, the read-only lines and the legend';
  await cellMenu(0, TYPES[0], 'window.suppliers');
  await page.waitForSelector(`${DRAWER} ${testId('window-suppliers')}`);
  await page.click(`${DRAWER} [role="tab"]:has-text("Details")`);
  await page.waitForSelector(testId('form-transition'));
  await drawerTitle('Edit PN Level');
  await page.waitForSelector(`${testId('form-transition')} fieldset[data-group="ece"]:not([hidden])`);
  await has(`${testId('form-transition')} fieldset[data-group="ece"]`, 'ECE QTY New HW');
  await page.click(testId('form-view-PN Level Fields'));
  await page.waitForSelector(`${testId('form-transition')} fieldset[data-group="Identification"]:not([hidden])`);
  await has(`${testId('form-info-levelRead')} [data-info="PDESC"]`, 'Bracket');
  await has(`${testId('form-info-levelRead')} [data-info="PART"]`, '0332417130');
  await has(testId('form-transition'), 'Grey boxes are read only.');
  if (await page.isVisible(`${testId('form-transition')} fieldset[data-group="ece"]`)) throw new Error('the General view is still shown under PN Level Fields');
  await page.click(testId('drawer-close'));
  await page.waitForSelector(DRAWER, { state: 'detached' });

  step = 'F-SCH-40 C-SCH-52 Set type...: the Substantiation Type of the PN Level, one gesture named in the Undo list';
  await cellMenu(0, TYPES[0], 'work.subset');
  await page.waitForSelector(testId('work-subset'));
  await has(testId('work-subset'), 'Substantiation Type of 1 PN Level(s)');
  await page.click(testId('work-subset-apply'));
  await page.waitForSelector(testId('work-subset'), { state: 'detached' });
  await has(testId('toast'), '1 PN Level(s) set to no type.');

  step = 'F-SCH-34 Dependencies...: the line of the cell with float and critical, its links, Choose a line';
  await cellMenu(0, TYPES[0], 'work.predecessors');
  await page.waitForSelector(testId('deps'));
  await has(testId('deps-title'), 'PN Level P-100 / 0332417130');
  for (const column of ['Activity', 'Code', 'Status', 'Due', 'Float', 'Critical']) await page.waitForSelector(`${testId('deps-items')} thead >> text=${column}`);
  await has(testId('deps-help'), 'Source: Type, the links of its activity type');
  await page.waitForSelector(testId('deps-go'));
  await page.click(testId('deps-lines-back'));
  await has(testId('deps-title'), 'Choose a line');
  await has(testId('deps-lines'), 'Project steps');
  await has(testId('deps-lines'), 'PN Level 0332417130');
  await page.click(testId('deps-open'));
  await page.waitForSelector(testId('deps-lines-back'));
  await page.click(testId('deps-close'));
  await page.waitForSelector(testId('deps'), { state: 'detached' });

  step = 'F-SCH-24 F-SCH-27 All PN Levels...: the list of the project, New PN Level for several parts at once, the question of a deletion';
  await page.keyboard.press('Control+k');
  await page.fill(testId('palette-input'), 'All PN Levels');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${DRAWER} ${testId('window-pnLevels')}`);
  await drawerTitle('PN Levels');
  for (const column of ['Project', 'Part', 'From Supplier']) await page.waitForSelector(`${DRAWER} ${testId('grid-transition')} thead >> text=${column}`);
  await page.click(`${DRAWER} ${testId('records-add')}`);
  await page.waitForSelector(testId('form-transition'));
  await drawerTitle('New PN Level');
  await page.click(testId('form-submit'));
  await has(testId('form-errors'), 'Please select at least one Part.');
  await page.click(testId('form-cancel'));
  // F-SCH-27: the question of a deletion names the PN Level and what leaves with it; answered No, nothing is deleted.
  await page.waitForSelector(`${DRAWER} ${testId('window-pnLevels')}`);
  await page.click(`${DRAWER} ${testId('grid-transition')} tbody tr[data-row-id] td.grid__gutter`);
  await page.click(`${DRAWER} ${testId('cmd-record.delete')}`);
  await page.waitForSelector(testId('dialog-question'));
  const deletion = (await page.innerText(testId('dialog-question'))).replace(/\s+/g, ' ');
  for (const wanted of ['Delete PN Level P-100 / ', 'It leaves every view and list', 'Nothing is erased: Setup > Restore Deleted... brings it back.']) if (!deletion.includes(wanted)) throw new Error(`"${wanted}" is missing in the question of the deletion: ${deletion}`);
  await page.click(`${testId('dialog-question')} [data-answer="no"]`);
  await page.waitForSelector(testId('dialog-question'), { state: 'detached' });

  step = 'F-SCH-07 Tasks... from a line of the Agenda: the checklist of its activity, named by its id';
  await page.keyboard.press('Escape');
  await page.waitForSelector(DRAWER, { state: 'detached' });
  await page.evaluate(() => { location.hash = location.hash.replace(/\/[^/]*$/, '/agenda'); });
  await page.waitForSelector(testId('agenda-view'));
  // The dated activities of this file are overdue or within 26 weeks, whatever the day the smoke runs.
  await page.fill('#agenda-weeks', '26');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${testId('agenda-grid')} tbody tr[data-row-id]`);
  await page.click(`${testId('agenda-grid')} tbody tr[data-row-id] td[data-column="label"]`, { button: 'right' });
  await page.click('[role="menuitem"][data-command="window.tasks"]');
  await page.waitForSelector(`${DRAWER} ${testId('window-tasks')}`);
  await drawerTitle('Tasks - P-100');
  await page.keyboard.press('Escape');
  await page.waitForSelector(DRAWER, { state: 'detached' });

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:matrix: OK - project, PN Levels, typed dates, modes, pasted block, mass update, undo, saved view; the windows of the Schedule (Tasks, activity form, Suppliers, PN Level form, Set type, Dependencies, PN Levels, Tasks from the Agenda).');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:matrix: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
