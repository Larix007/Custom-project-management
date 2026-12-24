// End-to-end smoke test: opens the built single file from file://, starts a
// generic workspace from the first-run screen, creates a project and a task
// through the interface, reloads the page and checks that both are still
// there; then starts over with the Tracker pack and checks that its seeded
// reference lists show in the generic screens and are kept after a reload.
// Run after a build: npm run build && npm run smoke.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const PROJECT = 'Projet de fumée';
const TASK = 'Première tâche';
const SUB_TASK = 'Sous-tâche';
// What the Tracker pack delivers (its seeds): the count of each list and one of its rows.
const TRACKER_LISTS = [
  { entity: 'activityType', title: 'Activity Types', count: 76, sample: 'SSRB Sourcing Strategy' },
  { entity: 'role', title: 'Roles', count: 23, sample: 'Support to Operation - Project' },
  { entity: 'stage', title: 'Stages', count: 5, sample: 'Sourcing Strategy' },
];
const testId = (id) => `[data-testid="${id}"]`;
// The tasks view only: the drawer shows the sub-tasks in a grid of its own.
const taskRows = `${testId('view-tasks')} tbody tr[data-row-id]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  // The file must stand alone: any request other than the page itself is a defect.
  page.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  const expectText = async (selector, text) => {
    const shown = (await page.innerText(selector)).trim();
    if (!shown.includes(text)) throw new Error(`expected "${text}" in ${selector}, found "${shown}"`);
  };

  /** The seeded reference lists of the Tracker, each one in the generic list screen. */
  const trackerLists = async () => {
    for (const list of TRACKER_LISTS) {
      await page.click(testId('rail-settings'));
      await expectText(testId(`settings-list-${list.entity}`), list.title);
      await expectText(`${testId(`settings-list-${list.entity}`)} .linklist__count`, String(list.count));
      await page.click(testId(`settings-list-${list.entity}`));
      await page.waitForSelector(testId(`list-${list.entity}`));
      await expectText('.page__title', list.title);
      await expectText(testId('records-counter'), String(list.count));
      await expectText(testId(`list-${list.entity}`), list.sample);
    }
  };

  step = 'open the file';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  for (const choice of ['first-run-generic', 'first-run-tracker', 'first-run-import']) await page.waitForSelector(testId(choice));
  await expectText(testId('first-run-generic'), 'Projet générique');
  await expectText(testId('first-run-tracker'), 'Tracker v2');
  await expectText(testId('first-run-import'), 'Importer un fichier .jalons.json');

  step = 'start a generic workspace';
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.waitForSelector(testId('load-demo'));

  step = 'a refused form keeps what was typed';
  await page.click(testId('empty-new-project'));
  await page.waitForSelector(testId('drawer'));
  await page.fill('#form-project-name', PROJECT);
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-errors'));
  if ((await page.inputValue('#form-project-name')) !== PROJECT) throw new Error('the name typed was lost after the refusal');
  // A required field says so to a screen reader (the star is only seen), and the one refused is marked invalid with its reason.
  for (const id of ['#form-project-name', '#form-project-code']) {
    if ((await page.getAttribute(id, 'aria-required')) !== 'true') throw new Error(`${id} is required and does not say so (aria-required)`);
  }
  if ((await page.getAttribute('#form-project-code', 'aria-invalid')) !== 'true') throw new Error('the empty code is refused and not marked invalid');
  if (!(await page.getAttribute('#form-project-code', 'aria-describedby'))?.includes('form-project-code-error')) throw new Error('the refused code does not point to its error');

  step = 'create a project';
  await page.fill('#form-project-code', 'FUMEE');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  await expectText(testId('project-title'), PROJECT);
  const projectHash = await page.evaluate(() => location.hash);

  step = 'create a task in place';
  await page.fill(`${testId('view-tasks')} ${testId('grid-add')}`, TASK);
  await page.keyboard.press('Enter');
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 1, taskRows);
  await expectText(`${taskRows} td[data-column="title"]`, TASK);

  step = 'edit a cell in place';
  await page.click(`${taskRows} td[data-column="due"]`);
  await page.keyboard.type('15/01/2027');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    (selector) => document.querySelector(`${selector} td[data-column="due"]`)?.textContent?.includes('2027-01-15'), taskRows,
  );

  step = 'create a sub-task from the drawer';
  await page.hover(taskRows);
  await page.click(`${taskRows} ${testId('row-open')}`);
  await page.waitForSelector(testId('drawer'));
  await page.click(`${testId('drawer')} [role="tab"] >> nth=1`);
  await page.fill(`${testId('drawer')} ${testId('grid-add')}`, SUB_TASK);
  await page.keyboard.press('Enter');
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, taskRows);
  await page.click(testId('drawer-close'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });

  step = 'undo and redo';
  await page.click(testId('undo'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 1, taskRows);
  await page.click(testId('redo'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, taskRows);

  step = 'find the task from the command palette';
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.keyboard.type('premiere');
  await page.waitForSelector('[data-palette-id^="record:workItem"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('palette'), { state: 'detached' });

  // The history panel: an edit and a deletion, both undone from the panel, kept undone through a
  // reload, then redone - from the panel and with the keys.
  const historyLines = `${testId('history-panel')} ${testId('history-line')}`;
  const rowCount = (count) => page.waitForFunction(({ selector, count: wanted }) => document.querySelectorAll(selector).length === wanted, { selector: taskRows, count });
  const dueShows = (day) => page.waitForFunction(
    ({ selector, day: wanted }) => document.querySelector(`${selector} td[data-column="due"]`)?.textContent?.includes(wanted), { selector: taskRows, day },
  );
  const lineOf = (label) => page.locator(historyLines).filter({ hasText: label }).first();
  const undoneLines = (count) => page.waitForFunction(
    ({ selector, count: wanted }) => document.querySelectorAll(`${selector}[data-state="undone"]`).length === wanted, { selector: historyLines, count },
  );

  step = 'history: an edit, with its note that offers to undo';
  await page.click(`${taskRows} td[data-column="due"]`);
  await page.keyboard.type('20/02/2027');
  await page.keyboard.press('Enter');
  await dueShows('2027-02-20');
  await page.waitForSelector(`${testId('toast')} .toast__action >> text=Annuler`);

  step = 'history: a deletion';
  await page.locator(taskRows).nth(1).hover();
  await page.locator(taskRows).nth(1).locator('button[aria-label="Supprimer"]').click();
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await rowCount(1);

  step = 'history: the panel lists both, with who, what and the detail';
  await page.keyboard.press('Control+Shift+H');
  await page.waitForSelector(testId('history-panel'));
  await expectText(`${historyLines} >> nth=0`, 'Suppression');
  await expectText(`${historyLines} >> nth=1`, 'Modification');
  await expectText(`${historyLines} >> nth=1`, 'Moi');
  await lineOf('Modification').locator(testId('history-toggle')).click();
  const detail = lineOf('Modification').locator(testId('history-detail'));
  for (const text of [TASK, '2027-01-15', '2027-02-20']) {
    if (!(await detail.innerText()).includes(text)) throw new Error(`the detail of the edit does not show "${text}"`);
  }

  step = 'history: undo only the edit, out of order';
  await lineOf('Modification').locator(testId('history-undo-only')).click();
  await dueShows('2027-01-15');
  await rowCount(1);
  await undoneLines(1);

  step = 'history: undo up to the deletion';
  await page.locator(`${historyLines}[data-state="done"]`).filter({ hasText: 'Suppression' }).first().locator(testId('history-undo-to')).click();
  await rowCount(2);
  await undoneLines(2);

  step = 'history: after a reload both are still undone, and are redone';
  await saved();
  await page.reload();
  await page.waitForSelector(testId('project-page'));
  await rowCount(2);
  await dueShows('2027-01-15');
  await page.click(testId('open-history'));
  await page.waitForSelector(testId('history-panel'));
  await undoneLines(2);
  await page.locator(`${historyLines}[data-state="undone"]`).filter({ hasText: 'Modification' }).locator(testId('history-redo')).click();
  await dueShows('2027-02-20');
  await undoneLines(1);
  // The other one with the key, which works everywhere.
  await page.keyboard.press('Control+Y');
  await rowCount(1);
  await undoneLines(0);

  step = 'history: Ctrl+Z twice brings both back';
  await page.click(`${testId('history-panel')} ${testId('drawer-close')}`);
  await page.waitForSelector(testId('history-panel'), { state: 'detached' });
  await page.keyboard.press('Control+Z');
  await rowCount(2);
  await page.keyboard.press('Control+Z');
  await dueShows('2027-01-15');

  step = 'reload: everything is still there';
  await saved();
  await page.reload();
  await page.waitForSelector(testId('project-page'));
  if ((await page.evaluate(() => location.hash)) !== projectHash) throw new Error('the page did not come back to the project');
  await expectText(testId('project-title'), PROJECT);
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, taskRows);
  await expectText(`${taskRows} >> nth=0`, TASK);
  await expectText(`${taskRows} >> nth=0`, '2027-01-15');
  await expectText(`${taskRows} >> nth=1`, SUB_TASK);

  step = 'the project is in the list of projects';
  await page.click(testId('rail-projects'));
  await page.waitForSelector(testId('projects-list'));
  await expectText(`${testId('grid-project')} tbody tr[data-row-id]`, PROJECT);
  await expectText(testId('records-counter'), '1');

  step = 'start over: back to the first-run screen';
  await page.click(testId('rail-settings'));
  await page.click(testId('new-workspace'));
  await page.click(`${testId('dialog-question')} [data-answer="no"]`);
  await page.waitForSelector(testId('dialog-question'), { state: 'detached' });
  await page.waitForSelector(testId('settings-page'));
  await page.click(testId('new-workspace'));
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await page.waitForSelector(testId('first-run'));

  step = 'start a Tracker workspace';
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await expectText(testId('projects-page'), 'Projects');
  if ((await page.locator(`${testId('grid-project')} tbody tr[data-row-id]`).count()) !== 0) throw new Error('the generic project is still there');
  // Adapted with the shell lot: the Tracker pack declares its own demonstration (Set_Demo, F-APP-04). What is offered
  // here is that one, never the generic one; loading it is one gesture, taken back so that the workspace is empty again.
  await page.click(testId('load-demo'));
  await page.click(`${testId('dialog-message')} [data-answer="ok"]`);
  await expectText(testId('projects-page'), 'DEMO-001');
  if ((await page.locator(testId('projects-page')).innerText()).includes('ATLAS')) throw new Error('the generic demonstration is offered in a Tracker workspace');
  await page.click(testId('undo'));
  await page.waitForFunction(() => !document.querySelector('[data-testid="projects-page"]')?.textContent?.includes('DEMO-001'));
  await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button[aria-label]').forEach((button) => button.click()));
  if ((await page.locator(`${testId('grid-project')} tbody tr[data-row-id]`).count()) !== 0) throw new Error('undoing the demonstration leaves projects');
  await trackerLists();

  step = 'reload: the Tracker workspace is still there';
  await saved();
  await page.reload();
  await page.waitForSelector(testId('settings-page'));
  await trackerLists();

  step = 'export, start over, import the file from the first-run screen';
  await page.click(testId('rail-settings'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(testId('export'))]);
  const exported = await download.path();
  if (!download.suggestedFilename().endsWith('.jalons.json')) throw new Error(`exported as ${download.suggestedFilename()}`);
  await page.click(testId('new-workspace'));
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await page.waitForSelector(testId('first-run'));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(testId('first-run-import'))]);
  await chooser.setFiles(exported);
  await page.waitForSelector(testId('projects-page'));
  await trackerLists();

  step = 'no error on the way';
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke: ok (generic workspace: project, task and sub-task created through the interface, kept after a reload;'
    + ' history: an edit and a deletion undone from the panel, still undone after a reload, redone;'
    + ` Tracker workspace: ${TRACKER_LISTS.map((list) => `${list.count} ${list.title}`).join(', ')} seeded, kept after a reload and after an export and an import)`);
} catch (error) {
  console.error(`smoke: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
