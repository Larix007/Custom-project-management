// End-to-end smoke test of the project views: on the generic pack, builds a
// three-level tree of tasks with dependencies in the Tasks view (add in
// place, indent with Tab, outdent with Shift+Tab), checks the WBS codes and
// the roll-ups, opens the WBS diagram (same codes, folding, add in place,
// SVG export) and undoes; then the overview, the comments of a record and
// the favourites of the Projects page.
// Run after a build: npm run build && node tools/smoke-outline.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-outline: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const TASKS = testId('view-tasks');
const taskRows = `${TASKS} tbody tr[data-row-id]`;
const cell = (row, column) => `${TASKS} td[data-r="${row}"][data-column="${column}"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR', acceptDownloads: true });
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
  const expectEqual = (found, wanted, what) => {
    if (JSON.stringify(found) !== JSON.stringify(wanted)) throw new Error(`${what}: expected ${JSON.stringify(wanted)}, found ${JSON.stringify(found)}`);
  };
  const expectIn = async (selector, text) => {
    const shown = (await page.locator(selector).first().innerText()).trim();
    if (!shown.includes(text)) throw new Error(`expected "${text}" in ${selector}, found "${shown}"`);
  };
  const column = (id) => page.$$eval(`${taskRows} td[data-column="${id}"]`, (cells) => cells.map((td) => td.textContent.trim()));
  const tree = async () => {
    const codes = await column('_wbs');
    const titles = await column('title');
    return codes.map((code, index) => `${code} ${titles[index]}`);
  };
  const waitTree = async (wanted, what) => {
    try {
      await page.waitForFunction(({ selector, wanted: expected }) => {
        const rows = [...document.querySelectorAll(selector)].map((row) => `${row.querySelector('td[data-column="_wbs"]')?.textContent?.trim()} ${row.querySelector('td[data-column="title"]')?.textContent?.trim()}`);
        return JSON.stringify(rows) === JSON.stringify(expected);
      }, { selector: taskRows, wanted }, { timeout: 5000 });
    } catch {
      expectEqual(await tree(), wanted, what);
    }
  };
  const rowOf = async (title) => {
    const titles = await column('title');
    const index = titles.indexOf(title);
    if (index < 0) throw new Error(`no row titled ${title} among ${titles.join(', ')}`);
    return index;
  };
  // The grid draws the columns in sight only: the one wanted is scrolled to first.
  const reach = async (columnId) => {
    for (let left = 0; left <= 3000; left += 240) {
      const there = await page.evaluate(({ selector, column: id, left: at }) => {
        document.querySelector(`${selector} .grid__scroll`).scrollLeft = at;
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
          const found = document.querySelector(`${selector} tbody td[data-column="${id}"]`);
          const box = found?.getBoundingClientRect();
          const frame = document.querySelector(`${selector} .grid__scroll`).getBoundingClientRect();
          done(Boolean(box) && box.right <= frame.right && box.left >= frame.left);
        })));
      }, { selector: TASKS, column: columnId, left });
      if (there) return;
    }
    throw new Error(`the column ${columnId} cannot be reached`);
  };
  const type = async (title, columnId, text) => {
    await reach(columnId);
    await page.click(cell(await rowOf(title), columnId));
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  };
  const shows = async (title, columnId, text) => {
    await reach(columnId);
    await seen(title, columnId, text);
  };
  const seen = (title, columnId, text) => page.waitForFunction(({ selector, title: wanted, column: id, text: expected }) => {
    const row = [...document.querySelectorAll(selector)].find((candidate) => candidate.querySelector('td[data-column="title"]')?.textContent?.trim() === wanted);
    return row?.querySelector(`td[data-column="${id}"]`)?.textContent?.includes(expected);
  }, { selector: taskRows, title, column: columnId, text });

  step = 'start a generic workspace and a project';
  await page.goto(url);
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));

  step = 'tasks: add five rows in place';
  for (const [index, title] of ['Études', 'Plans', 'Plan de masse', 'Permis', 'Travaux'].entries()) {
    await page.fill(`${TASKS} ${testId('grid-add')}`, title);
    await page.keyboard.press('Enter');
    await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count, { selector: taskRows, count: index + 1 });
  }
  await waitTree(['1 Études', '2 Plans', '3 Plan de masse', '4 Permis', '5 Travaux'], 'flat list');

  step = 'tasks: indent with Tab to build three levels';
  await page.click(cell(await rowOf('Plans'), 'title'));
  await page.keyboard.press('Tab');
  await waitTree(['1 Études', '1.1 Plans', '2 Plan de masse', '3 Permis', '4 Travaux'], 'after one Tab');
  await page.click(cell(await rowOf('Plan de masse'), 'title'));
  await page.keyboard.press('Tab');
  await waitTree(['1 Études', '1.1 Plans', '1.2 Plan de masse', '2 Permis', '3 Travaux'], 'after two Tabs');
  await page.keyboard.press('Tab');
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '2 Permis', '3 Travaux'], 'three levels');
  await page.click(cell(await rowOf('Permis'), 'title'));
  await page.click(testId('outline-indent'));
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux'], 'indent from the toolbar');

  step = 'tasks: outdent with Shift+Tab, and undo it';
  await page.click(cell(await rowOf('Permis'), 'title'));
  await page.keyboard.press('Shift+Tab');
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '2 Permis', '3 Travaux'], 'after Shift+Tab');
  await page.keyboard.press('Control+Z');
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux'], 'after undo');

  step = 'tasks: dependencies typed by WBS code';
  await type('Travaux', '_links', '1.2; 1.1.1');
  await shows('Travaux', '_links', '1.1.1; 1.2');
  await type('Permis', '_links', '2');
  await page.waitForSelector(`${TASKS} ${testId('grid-report')}`);
  if (!(await page.innerText(`${TASKS} ${testId('grid-report')}`)).includes('dépend déjà')) throw new Error('the loop of dependencies is not refused with its reason');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  step = 'tasks: dates and loads roll up to the parents';
  await type('Plan de masse', 'due', '10/03/2027');
  await shows('Plan de masse', 'due', '2027-03-10');
  await type('Permis', 'due', '20/04/2027');
  await shows('Permis', 'due', '2027-04-20');
  await shows('Plans', 'due', '2027-03-10');
  await shows('Études', 'due', '2027-04-20');
  await type('Plan de masse', 'estimate', '3');
  await type('Permis', 'estimate', '1');
  await shows('Études', 'estimate', '4');
  await type('Plan de masse', 'status', 'Terminée');
  await shows('Études', 'progress', '75');
  // A computed cell is not typed in: it says where the value comes from.
  await reach('due');
  await page.click(cell(await rowOf('Études'), 'due'));
  await page.keyboard.type('1');
  await page.waitForSelector(`${TASKS} ${testId('grid-notice')}`);
  await page.keyboard.press('Escape');

  step = 'tasks: fold a branch';
  await reach('title');
  await page.click(`${cell(await rowOf('Plans'), 'title')} ${testId('outline-toggle')}`);
  await waitTree(['1 Études', '1.1 Plans', '1.2 Permis', '2 Travaux'], 'Plans folded');
  await page.click(testId('outline-expand-all'));
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux'], 'expanded');

  step = 'tasks: change two rows at once';
  await page.click(cell(await rowOf('Permis'), 'title'));
  await page.keyboard.down('Shift');
  await page.click(cell(await rowOf('Travaux'), 'title'));
  await page.keyboard.up('Shift');
  await page.click(testId('outline-bulk'));
  await page.waitForSelector(testId('outline-bulk-dialog'));
  await page.click('#outline-bulk-column');
  await page.click('[role="option"] >> text=Priorité');
  await page.click('#outline-bulk-value');
  await page.click('[role="option"] >> text=Haute');
  await page.click(testId('outline-bulk-apply'));
  await page.waitForSelector(testId('outline-bulk-dialog'), { state: 'detached' });
  await shows('Permis', 'priority', 'Haute');
  await shows('Travaux', 'priority', 'Haute');
  await page.keyboard.press('Control+Z');
  await shows('Travaux', 'priority', 'Normale');

  step = 'tasks: drag a row onto another one, and undo';
  await reach('title');
  const grip = page.locator(`${cell(await rowOf('Travaux'), 'title')} [data-outline-grip]`);
  // Dragging a selected row moves the whole selection: only Travaux is selected first.
  await page.click(cell(await rowOf('Travaux'), 'title'));
  await page.hover(cell(await rowOf('Travaux'), 'title'));
  await grip.dragTo(page.locator(cell(await rowOf('Permis'), 'title')));
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '1.2.1 Travaux'], 'Travaux dropped inside Permis');
  await page.keyboard.press('Control+Z');
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux'], 'drop undone');

  step = 'tasks: the scheme of the codes is changed in the application, previewed, and undone';
  await page.click(testId('outline-options'));
  await page.waitForSelector(testId('outline-options-dialog'));
  await page.fill('#outline-prefix', 'CH-');
  await page.fill('#outline-separator', '/');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.includes('CH-1/2/1'), testId('outline-preview'));
  await page.fill('#outline-separator', '');
  await page.click(testId('outline-options-save'));
  await page.waitForSelector(testId('outline-options-problem'));
  await page.fill('#outline-separator', '/');
  await page.click(testId('outline-options-save'));
  await page.waitForSelector(testId('outline-options-dialog'), { state: 'detached' });
  await waitTree(['CH-1 Études', 'CH-1/1 Plans', 'CH-1/1/1 Plan de masse', 'CH-1/2 Permis', 'CH-2 Travaux'], 'codes under the new scheme');
  await page.click(testId('undo'));
  await waitTree(['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux'], 'scheme undone');

  step = 'wbs: the same tree as a diagram';
  await page.click('.page__tabs [role="tab"] >> text=WBS');
  await page.waitForSelector(testId('view-wbs'));
  const nodes = () => page.$$eval(`${testId('view-wbs')} ${testId('wbs-node')}`, (boxes) => boxes.map((box) => `${box.dataset.code} ${box.querySelector('.wbs__title')?.textContent?.trim()}`.trim()));
  expectEqual((await nodes()).sort(), ['1 Études', '1.1 Plans', '1.1.1 Plan de masse', '1.2 Permis', '2 Travaux', 'Chantier'].sort(), 'nodes of the diagram');
  await page.click(`${testId('wbs-node')}[data-code="1.1"] ${testId('wbs-toggle')}`);
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 5, `${testId('view-wbs')} ${testId('wbs-node')}`);
  await page.click(testId('wbs-expand-all'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 6, `${testId('view-wbs')} ${testId('wbs-node')}`);

  step = 'wbs: outline mode, add a child in place, undo';
  await page.click(`${testId('view-wbs')} [role="radio"] >> text=Plan`);
  await page.waitForSelector(`${testId('wbs-canvas')}[data-mode="outline"]`);
  await page.hover(`${testId('wbs-node')}[data-code="2"]`);
  await page.click(`${testId('wbs-node')}[data-code="2"] ${testId('wbs-add')}`);
  await page.fill(testId('wbs-add-input'), 'Gros œuvre');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${testId('wbs-node')}[data-code="2.1"]`);
  await page.click(testId('undo'));
  await page.waitForSelector(`${testId('wbs-node')}[data-code="2.1"]`, { state: 'detached' });

  step = 'wbs: zoom, fit, export as SVG and as PNG';
  const zoom = async () => Number.parseInt((await page.innerText(testId('wbs-zoom'))).replace(/\D/g, ''), 10);
  const before = await zoom();
  await page.click(testId('wbs-zoom-in'));
  if (!((await zoom()) > before)) throw new Error(`zoom in left the zoom at ${await zoom()} %`);
  await page.click(testId('wbs-fit'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(testId('wbs-export-svg'))]);
  if (!download.suggestedFilename().endsWith('.svg')) throw new Error(`exported as ${download.suggestedFilename()}`);
  const svgText = readFileSync(await download.path(), 'utf8');
  if (!svgText.startsWith('<svg') || !svgText.includes('Plan de masse') || !svgText.includes('1.1.1')) throw new Error('the SVG exported does not hold the tree');
  const [png] = await Promise.all([page.waitForEvent('download'), page.click(testId('wbs-export-png'))]);
  if (!png.suggestedFilename().endsWith('.png')) throw new Error(`exported as ${png.suggestedFilename()}`);
  if (readFileSync(await png.path()).subarray(1, 4).toString('latin1') !== 'PNG') throw new Error('the PNG exported is not a PNG image');

  step = 'overview: the widgets of the project, laid out by the pack';
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-wbs.png') });
  await page.click('.page__tabs [role="tab"] >> text=Aperçu');
  await page.waitForSelector(testId('overview-key-dates'));
  await expectIn(testId('overview-key-dates'), 'Dernière échéance');
  await expectIn(testId('overview-key-dates'), '2027-04-20');
  // Two leaves count (Plan de masse, done; Permis, open); Travaux is a third one: one of three is done.
  await expectIn(testId('overview-progress-total'), '33 %');
  await page.waitForSelector(testId('overview-history'));
  await expectIn(testId('overview-history'), 'Tâche');
  await page.waitForSelector(testId('overview-lifecycle'));
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-overview.png') });

  step = 'comments: written on a task, counted on its tab, undone and redone, listed in its history';
  await page.click('.page__tabs [role="tab"] >> text=Tâches');
  await page.waitForSelector(TASKS);
  await reach('title');
  await page.hover(cell(await rowOf('Permis'), 'title'));
  await page.click(`${taskRows} >> nth=${await rowOf('Permis')} >> ${testId('row-open')}`);
  await page.waitForSelector(testId('drawer'));
  await page.click(`${testId('drawer')} [role="tab"] >> text=Commentaires`);
  await page.fill(testId('comment-input'), 'Dossier déposé en mairie');
  await page.click(testId('comment-add'));
  await page.waitForSelector(`${testId('comment')} >> text=Dossier déposé en mairie`);
  await expectIn(`${testId('drawer')} [role="tab"] >> text=Commentaires`, '1');
  // The drawer covers the buttons of the top bar: the shortcuts of the history are used, from one of its tabs.
  await page.focus(`${testId('drawer')} [role="tab"] >> text=Commentaires`);
  await page.keyboard.press('Control+Z');
  await page.waitForSelector(testId('comment'), { state: 'detached' });
  await page.keyboard.press('Control+Y');
  await page.waitForSelector(testId('comment'));
  await page.click(`${testId('drawer')} [role="tab"] >> text=Historique`);
  await page.waitForSelector(testId('record-history'));
  if ((await page.locator(`${testId('record-event')}[data-op="comment"]`).count()) !== 1) throw new Error('the comment is not in the history of the task');
  if ((await page.locator(`${testId('record-event')}[data-op="insert"]`).count()) !== 1) throw new Error('the creation of the task is not in its history');
  await expectIn(testId('record-history'), 'Échéance');
  await page.click(`${testId('drawer')} [role="tab"] >> text=Dépendances`);
  await page.waitForSelector(testId('dependencies-panel'));
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-drawer.png') });
  await page.keyboard.press('Escape');

  step = 'projects: the portfolio, its favourites and the entry of the models';
  await page.click(testId('rail-projects'));
  await page.waitForSelector(testId('projects-list'));
  await page.waitForSelector(testId('project-from-template'));
  const projectRows = `${testId('grid-project')} tbody tr[data-row-id]`;
  await page.fill(`${testId('projects-list')} ${testId('grid-add')}`, 'Second projet');
  await page.keyboard.press('Enter');
  await page.waitForSelector(testId('drawer'));
  await page.fill('#form-project-code', 'P2');
  await page.click(testId('form-submit'));
  // A new project opens its own page.
  await page.waitForFunction(() => document.querySelector('[data-testid="project-title"]')?.textContent === 'Second projet');
  await page.click(testId('rail-projects'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, projectRows);
  await expectIn(testId('projects-favourites'), '0');
  await page.click(`${projectRows} >> nth=0 >> ${testId('project-star')}`);
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.includes('1'), testId('projects-favourites'));
  await page.click(testId('projects-favourites'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 1, projectRows);
  await expectIn(projectRows, 'Chantier');
  await expectIn(`${testId('projects-list')} ${testId('records-counter')}`, '1');
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-projects.png') });
  await page.click(testId('projects-favourites'));
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, projectRows);

  step = 'the same views on the Tracker pack: project -> stage -> activity';
  await page.click(testId('rail-settings'));
  await page.click(testId('new-workspace'));
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await page.waitForSelector(testId('first-run'));
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  await page.click('.page__tabs [role="tab"] >> text=Activity Tree');
  const TREE = testId('view-activityTree');
  await page.waitForSelector(TREE);
  // An activity needs its type: the add button opens the form of the pack.
  await page.click(`${TREE} ${testId('records-add')}`);
  await page.waitForSelector(testId('form-activity'));
  await page.click('#form-activity-type');
  await page.click('[role="option"] >> nth=0');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-activity'), { state: 'detached' });
  await page.keyboard.press('Escape');
  // The stage of its type groups it: one group row, one activity row numbered under it.
  await page.waitForFunction((selector) => document.querySelectorAll(`${selector} tbody tr[data-row-id]`).length === 2, TREE);
  const trackerCodes = await page.$$eval(`${TREE} tbody tr[data-row-id] td[data-column="_wbs"]`, (cells) => cells.map((td) => td.textContent.trim()));
  expectEqual(trackerCodes, ['1', '1.1'], 'codes of the Tracker tree');
  await page.click('.page__tabs [role="tab"] >> text=WBS');
  await page.waitForSelector(testId('view-wbs'));
  const kinds = await page.$$eval(`${testId('view-wbs')} ${testId('wbs-node')}`, (boxes) => boxes.map((box) => box.dataset.kind));
  expectEqual(kinds.sort(), ['group', 'item', 'root'], 'kinds of the nodes of the Tracker diagram');
  await page.click('.page__tabs [role="tab"] >> text=Overview');
  await page.waitForSelector(testId('overview-key-dates'));
  await expectIn(testId('overview-key-dates'), 'Project Start');
  await expectIn(testId('overview-progress-total'), '0 %');
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT.replace(/\.png$/, '-tracker.png') });

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-outline: ok (three levels built with Tab, codes 1 / 1.1 / 1.1.1, outdent undone, dependencies by code and a loop refused, dates, loads and progress rolled up, bulk change undone, a row dragged into another and undone, the scheme of the codes changed in the application and undone; WBS diagram folded, a child added in place and undone, zoom, SVG and PNG exported; overview widgets; a comment undone and redone, the history of a record; favourites of the portfolio; the same tree, diagram and overview on the Tracker pack)');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT, fullPage: false }).catch(() => undefined);
  console.error(`smoke-outline: failed at "${step}"\n${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
