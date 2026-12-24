// End-to-end check of the grid (architecture § 8 bis B) in the built single
// file: the gestures of a spreadsheet on the workbench (#/dev/grid) and on a
// real list of records, then the performance of 50,000 rows × 200 columns.
// Run after a build: npm run build && npm run smoke:grid.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails;
// GRID_SHOTS=<folder> keeps one screenshot per stage.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:grid: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

// Generous limits: they catch a grid that stopped being virtualised, not a slow machine.
const LIMITS = { renderMs: 3000, frameP95Ms: 120, frameMedianMs: 50, cells: 6000, jumpMs: 1500, sortMs: 6000 };
const STRESS = { rows: 50000, cols: 200 };
const FRAMES = 120;

const testId = (id) => `[data-testid="${id}"]`;
const LAB = testId('grid-lab-grid');
const cell = (row, column, grid = LAB) => `${grid} td[data-r="${row}"][data-column="${column}"]`;
const header = (column, grid = LAB) => `${grid} th[data-column="${column}"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });

  const text = async (row, column, grid = LAB) => (await page.innerText(cell(row, column, grid))).trim();
  const column = async (name, rows, grid = LAB) => {
    const values = [];
    for (const row of rows) values.push(await text(row, name, grid));
    return values;
  };
  const expectEqual = (found, wanted, what) => {
    if (JSON.stringify(found) !== JSON.stringify(wanted)) throw new Error(`${what}: expected ${JSON.stringify(wanted)}, found ${JSON.stringify(found)}`);
  };
  const shown = async (id) => (await page.innerText(testId(id))).replace(/\s+/g, ' ').trim();
  const headerOrder = (grid = LAB) => page.$$eval(`${grid} thead tr:last-child th[data-column]`, (cells) => cells.map((th) => th.dataset.column));
  const headerMenu = async (name, command, grid = LAB) => {
    await page.click(header(name, grid), { button: 'right' });
    await page.click(`[role="menu"] [data-command="${command}"]`);
  };
  const selectRange = async (from, to, grid = LAB) => {
    await page.click(cell(from[0], from[1], grid));
    await page.click(cell(to[0], to[1], grid), { modifiers: ['Shift'] });
  };
  const shot = async (name) => {
    if (process.env.GRID_SHOTS) await page.screenshot({ path: resolve(process.env.GRID_SHOTS, `${name}.png`) });
  };
  // The active cell follows its record through a sort or a filter, and the view follows it: back to the top to read the first rows.
  // The view follows a frame or two after the rows are sorted: the top is asked again until the grid stays there, first row drawn.
  const toTop = async (grid = LAB) => {
    await page.waitForFunction((selector) => {
      const scroll = document.querySelector(`${selector} .grid__scroll`);
      if (!scroll) return false;
      const still = scroll.scrollTop === 0 && document.querySelector(`${selector} td[data-r="0"]`) !== null;
      scroll.dataset.stillAtTop = still ? String(Number(scroll.dataset.stillAtTop ?? 0) + 1) : '0';
      if (!still) scroll.scrollTop = 0;
      return Number(scroll.dataset.stillAtTop) >= 3;
    }, grid, { polling: 50 });
    await page.evaluate((selector) => { delete document.querySelector(`${selector} .grid__scroll`).dataset.stillAtTop; }, grid);
  };
  const clipboardText = () => page.evaluate(() => navigator.clipboard.readText());
  const setClipboard = (value) => page.evaluate((plain) => navigator.clipboard.writeText(plain), value);

  step = 'open the workbench of the grid';
  await page.goto(url);
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.evaluate(() => { location.hash = '#/dev/grid'; });
  await page.waitForSelector(`${LAB} tbody tr[data-row-id]`);
  if ((await page.getAttribute(`${LAB} .grid__scroll`, 'role')) !== 'grid') throw new Error('the scroll area is not announced as a grid');

  step = 'range selection and status bar';
  const quantities = (await column('qty', [0, 1, 2, 3])).map(Number);
  await selectRange([0, 'qty'], [3, 'qty']);
  const sum = quantities.reduce((total, value) => total + value, 0);
  const figures = await shown('grid-aggregates');
  for (const [id, wanted] of [['sum', sum], ['average', Math.round((sum / 4) * 100) / 100], ['count', 4], ['min', Math.min(...quantities)], ['max', Math.max(...quantities)]]) {
    const found = (await shown(`grid-agg-${id}`)).replace(/[^\d.,-]/g, '').replace(',', '.');
    if (Number(found) !== wanted) throw new Error(`status bar ${id}: expected ${wanted}, found "${found}" in "${figures}"`);
  }
  if ((await page.locator(`${LAB} td.grid__cell--selected, ${LAB} td.grid__cell--active`).count()) !== 4) throw new Error('four cells should be selected');
  // A second range with Ctrl: both stay selected and the count follows.
  await page.click(cell(6, 'qty'), { modifiers: ['Control'] });
  await page.click(cell(7, 'qty'), { modifiers: ['Control', 'Shift'] });
  if (Number((await shown('grid-agg-count')).replace(/\D/g, '')) !== 6) throw new Error(`two ranges: expected a count of 6, found "${await shown('grid-aggregates')}"`);
  await shot('1-selection');

  step = 'type to replace, Enter goes down';
  await page.click(cell(0, 'qty'));
  await page.keyboard.type('10');
  await page.keyboard.press('Enter');
  await page.keyboard.type('20');
  await page.keyboard.press('Enter');
  expectEqual(await column('qty', [0, 1]), ['10', '20'], 'typed values');

  step = 'the first row behaves as any other (double click edits, a box is checked by a click and by the space bar)';
  await page.dblclick(cell(0, 'name'));
  await page.waitForSelector(`${cell(0, 'name')} input[type="text"]`);
  await page.keyboard.press('Escape');
  const box = `${cell(0, 'done')} input`;
  const checkedAtFirst = await page.isChecked(box);
  await page.click(box);
  await page.waitForFunction(({ selector, wanted }) => document.querySelector(selector).checked === wanted, { selector: box, wanted: !checkedAtFirst });
  await page.keyboard.press('Space');
  await page.waitForFunction(({ selector, wanted }) => document.querySelector(selector).checked === wanted, { selector: box, wanted: checkedAtFirst });
  // A whole column selected leaves the view where it is.
  await page.keyboard.press('Control+Space');
  if ((await page.evaluate((grid) => document.querySelector(`${grid} .grid__scroll`).scrollTop, LAB)) !== 0) throw new Error('selecting a column scrolled the grid');

  step = 'fill handle drag producing a series';
  await selectRange([0, 'qty'], [1, 'qty']);
  const handle = await page.locator(`${LAB} [data-fill-handle]`).boundingBox();
  const target = await page.locator(cell(5, 'qty')).boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  if ((await page.locator(`${LAB} td.grid__cell--fill`).count()) !== 4) throw new Error('the fill preview should cover four cells');
  await page.mouse.up();
  expectEqual(await column('qty', [0, 1, 2, 3, 4, 5]), ['10', '20', '30', '40', '50', '60'], 'filled series');
  const gesturesAfterFill = await shown('lab-history');
  if (!gesturesAfterFill.startsWith('5 ')) throw new Error(`two edits, two boxes checked and one fill are five gestures, found "${gesturesAfterFill}"`);
  await shot('2-fill');

  step = 'copy to the clipboard as TSV';
  const copied = [await column('name', [0, 1]), await column('qty', [0, 1])];
  await page.click(cell(0, 'name'));
  await page.keyboard.press('Shift+ArrowDown');
  // name and state sit side by side: the block copied is two rows of two cells.
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+C');
  const states = await column('state', [0, 1]);
  expectEqual(await clipboardText(), `${copied[0][0]}\t${states[0]}\n${copied[0][1]}\t${states[1]}`, 'clipboard text');
  const html = await page.evaluate(async () => {
    for (const item of await navigator.clipboard.read()) if (item.types.includes('text/html')) return (await item.getType('text/html')).text();
    return '';
  });
  if (!/<table/i.test(html) || (html.match(/<td/gi) ?? []).length !== 4) throw new Error(`the clipboard should hold an HTML table of four cells, found ${html}`);

  step = 'paste a 2 x 2 block onto a 4 x 4 selection';
  await setClipboard('1\t5\n2\t10');
  const before = await shown('lab-history');
  // amount, qty, progress and done are four columns in a row; the block is pasted on the first two pairs it fits.
  await selectRange([8, 'qty'], [11, 'qty']);
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === '1', cell(8, 'qty'));
  expectEqual(await column('qty', [8, 9, 10, 11]), ['1', '2', '1', '2'], 'pasted quantities');
  expectEqual((await column('progress', [8, 9, 10, 11])).map((value) => value.replace(/\s/g, '')), ['5%', '10%', '5%', '10%'], 'pasted progress');
  const order = await headerOrder();
  const four = order.slice(order.indexOf('name'), order.indexOf('name') + 4);
  await setClipboard('A1\tTo do\nA2\tDone');
  await selectRange([12, four[0]], [15, four[1]]);
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'A1', cell(12, 'name'));
  expectEqual(await column('name', [12, 13, 14, 15]), ['A1', 'A2', 'A1', 'A2'], 'pasted names');
  expectEqual(await column('state', [12, 13, 14, 15]), ['To do', 'Done', 'To do', 'Done'], 'pasted states');
  // The real 4 x 4: a 2 x 2 block tiled twice across and twice down, over a number, an amount, an integer and a text.
  await setClipboard('7\t8\n9\t11');
  await selectRange([16, 'c8'], [19, 'c8']);
  for (let index = 0; index < 3; index++) await page.keyboard.press('Shift+ArrowRight');
  if ((await shown('grid-agg-count')) === '' || (await page.locator(`${LAB} td.grid__cell--selected, ${LAB} td.grid__cell--active`).count()) !== 16) throw new Error('the 4 x 4 block is not selected');
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === '7', cell(16, 'c8'));
  const tiled = [];
  for (const row of [16, 17, 18, 19]) tiled.push([await text(row, 'c8'), await text(row, 'c9'), await text(row, 'c10'), await text(row, 'c11')]);
  expectEqual(tiled, [['7', '8.00', '7', '8'], ['9', '11.00', '9', '11'], ['7', '8.00', '7', '8'], ['9', '11.00', '9', '11']], 'the 4 x 4 paste');
  if ((await page.locator(testId('grid-report')).count()) !== 0) throw new Error(`nothing was refused, yet a report shows: ${await shown('grid-report')}`);
  if (!(await page.innerText(testId('grid-live'))).includes('16')) throw new Error(`the paste of 16 cells is not announced: "${await page.innerText(testId('grid-live'))}"`);
  const after = await shown('lab-history');
  if (Number.parseInt(after, 10) !== Number.parseInt(before, 10) + 3) throw new Error(`three pastes are three gestures: "${before}" then "${after}"`);
  // One undo takes the whole paste back.
  await page.click(testId('lab-undo'));
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() !== '7', cell(16, 'c8'));
  if ((await column('c11', [16, 17, 18, 19])).some((value) => value === '8' || value === '11')) throw new Error('the paste is still there after undo');
  if (Number.parseInt(await shown('lab-history'), 10) !== Number.parseInt(before, 10) + 2) throw new Error('undo should take one gesture back');
  await shot('3-paste');

  step = 'a refused cell is reported, the others are written';
  await setClipboard('ok\n' + 'x'.repeat(60) + '\nfine');
  await page.click(cell(20, 'name'));
  await page.keyboard.press('Control+V');
  await page.waitForSelector(testId('grid-report'));
  expectEqual(await column('name', [20, 22]), ['ok', 'fine'], 'cells written around the refused one');
  if ((await text(21, 'name')) === 'x'.repeat(60)) throw new Error('the refused cell was written');
  await page.keyboard.press('Escape');

  step = 'sort by column';
  await page.click(`${header('qty')} .grid__title`);
  await toTop();
  const ascending = (await column('qty', [0, 1, 2, 3, 4, 5])).map(Number);
  expectEqual(ascending, [...ascending].sort((a, b) => a - b), 'ascending quantities');
  await page.click(`${header('qty')} .grid__title`);
  await toTop();
  const descending = (await column('qty', [0, 1, 2, 3, 4, 5])).map(Number);
  expectEqual(descending, [...descending].sort((a, b) => b - a), 'descending quantities');
  if ((await page.getAttribute(header('qty'), 'aria-sort')) !== 'descending') throw new Error('the header does not announce its sort');
  await page.click(`${header('qty')} .grid__title`);
  await toTop();

  step = 'filter by column';
  await page.hover(header('state'));
  await page.click(`${header('state')} .grid__filter-btn`);
  await page.waitForSelector(testId('grid-filter-panel'));
  await page.click(`${testId('grid-filter-panel')} [data-filter-all]`);
  await page.click(`${testId('grid-filter-panel')} [data-filter-value="Done"]`);
  await page.keyboard.press('Escape');
  await toTop();
  const filtered = await shown('grid-count');
  const kept = Number(filtered.split('/')[0].replace(/\D/g, ''));
  if (!(kept > 0 && kept < 200) || !filtered.includes('200')) throw new Error(`filtered count: "${filtered}"`);
  expectEqual([...new Set(await column('state', [0, 1, 2, 3]))], ['Done'], 'states kept by the filter');
  await headerMenu('amount', 'filter');
  await page.click(`${testId('grid-filter-panel')} >> text=Condition`);
  await page.selectOption(`${testId('grid-filter-panel')} [data-filter-op="0"]`, 'gt');
  await page.fill(`${testId('grid-filter-panel')} [data-filter-input="0"]`, '10000');
  await page.keyboard.press('Enter');
  await page.waitForFunction((wanted) => Number(document.querySelector('[data-testid="grid-count"]')?.textContent?.split('/')[0].replace(/\D/g, '')) < wanted, kept);
  await toTop();
  const amounts = (await column('amount', [0, 1, 2])).map((value) => Number(value.replace(/[^\d.]/g, '')));
  if (amounts.some((value) => !(value > 10000))) throw new Error(`amounts kept by "> 10000": ${amounts.join(', ')}`);
  await shot('4-filter');
  await page.click(testId('grid-clear-filters'));
  await page.waitForFunction(() => !document.querySelector('[data-testid="grid-count"]')?.textContent?.includes('/'));
  await toTop();

  step = 'reorder a column by dragging its header';
  const from = await page.locator(`${header('due')} .grid__title`).boundingBox();
  const to = await page.locator(header('qty')).boundingBox();
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 6, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  const moved = await headerOrder();
  if (moved.indexOf('due') !== moved.indexOf('qty') + 1) throw new Error(`"due" should come right after "qty": ${moved.slice(0, 8).join(', ')}`);

  step = 'hide and freeze columns';
  await headerMenu('progress', 'hide');
  if ((await page.locator(header('progress')).count()) !== 0) throw new Error('the hidden column is still shown');
  await page.click(testId('grid-columns-open'));
  await page.click(`${testId('grid-columns-panel')} [data-column-shown="progress"]`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(header('progress'));
  await headerMenu('state', 'freeze');
  const frozen = await page.$$eval(`${LAB} thead tr:last-child th.grid__cell--frozen[data-column]`, (cells) => cells.map((th) => th.dataset.column));
  expectEqual(frozen, ['id', 'name', 'state'], 'frozen columns');
  await page.evaluate((grid) => { document.querySelector(`${grid} .grid__scroll`).scrollLeft = 600; }, LAB);
  await page.waitForTimeout(100);
  const stateBox = await page.locator(header('state')).boundingBox();
  const gridBox = await page.locator(`${LAB} .grid__scroll`).boundingBox();
  if (stateBox.x < gridBox.x || stateBox.x > gridBox.x + 400) throw new Error('the frozen column scrolled away');
  await shot('5-columns');
  await page.evaluate((grid) => { document.querySelector(`${grid} .grid__scroll`).scrollLeft = 0; }, LAB);

  step = 'group with subtotals';
  await headerMenu('state', 'group');
  await page.waitForSelector(`${LAB} tr[data-group]`);
  const groups = await page.locator(`${LAB} tr[data-group]`).count();
  await page.click(`${LAB} tr[data-group] [data-group-toggle]`);
  await page.waitForFunction((grid) => document.querySelector(`${grid} tr[data-group] [data-group-toggle]`)?.getAttribute('aria-expanded') === 'false', LAB);
  if (groups < 1) throw new Error('no group row');
  await shot('6-groups');
  await headerMenu('state', 'group');
  await page.waitForSelector(`${LAB} tr[data-group]`, { state: 'detached' });

  step = 'export the displayed rows';
  for (const format of ['xlsx', 'csv']) {
    await page.click(testId('grid-export'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(`[role="menu"] [data-command="${format}"]`)]);
    if (!download.suggestedFilename().endsWith(`.${format}`)) throw new Error(`exported as ${download.suggestedFilename()}`);
  }

  // The same grid on real records: one paste of several cells is ONE gesture of the history.
  const TASKS = `${testId('view-tasks')}`;
  const taskRows = `${TASKS} tbody tr[data-row-id]`;
  const titles = () => page.$$eval(`${taskRows} td[data-column="title"]`, (cells) => cells.map((td) => td.textContent.trim()));
  step = 'records: create a project and four tasks';
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Projet grille');
  await page.fill('#form-project-code', 'GRILLE');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  for (const [index, name] of ['Un', 'Deux', 'Trois', 'Quatre'].entries()) {
    await page.fill(`${TASKS} ${testId('grid-add')}`, name);
    await page.keyboard.press('Enter');
    await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count, { selector: taskRows, count: index + 1 });
  }
  expectEqual(await titles(), ['Un', 'Deux', 'Trois', 'Quatre'], 'tasks created');

  step = 'records: paste two cells onto four, in one gesture';
  await setClipboard('Alpha\nBeta');
  await selectRange([0, 'title'], [3, 'title'], TASKS);
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Alpha', cell(0, 'title', TASKS));
  expectEqual(await titles(), ['Alpha', 'Beta', 'Alpha', 'Beta'], 'pasted titles');
  await page.waitForSelector(`${testId('toast')} .toast__action >> text=Annuler`);
  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);

  step = 'records: undo the multi-cell paste as one step';
  await page.click(cell(0, 'title', TASKS));
  await page.keyboard.press('Control+Z');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Un', cell(0, 'title', TASKS));
  expectEqual(await titles(), ['Un', 'Deux', 'Trois', 'Quatre'], 'titles after ONE undo');
  await page.keyboard.press('Control+Y');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Alpha', cell(0, 'title', TASKS));
  expectEqual(await titles(), ['Alpha', 'Beta', 'Alpha', 'Beta'], 'titles after ONE redo');
  await page.keyboard.press('Control+Z');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Un', cell(0, 'title', TASKS));

  step = 'records: fill down and sort from the header';
  await selectRange([0, 'title'], [1, 'title'], TASKS);
  await page.keyboard.press('Control+D');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Un', cell(1, 'title', TASKS));
  expectEqual(await titles(), ['Un', 'Un', 'Trois', 'Quatre'], 'titles after Ctrl+D');
  await page.keyboard.press('Control+Z');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Deux', cell(1, 'title', TASKS));
  await page.click(`${header('title', TASKS)} .grid__title`);
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Deux', cell(0, 'title', TASKS));
  expectEqual(await titles(), ['Deux', 'Quatre', 'Trois', 'Un'], 'titles sorted');

  // After a cell was edited the browser may leave its caret in the "add a row" box: the clipboard still belongs to the cells.
  step = 'records: copy and paste once a cell was edited, the add line being there';
  await page.click(cell(0, 'title', TASKS));
  await page.keyboard.press('F2');
  await page.keyboard.type(' bis');
  await page.keyboard.press('Enter');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Deux bis', cell(0, 'title', TASKS));
  await setClipboard('nothing copied');
  await selectRange([0, 'title'], [1, 'title'], TASKS);
  await page.keyboard.press('Control+C');
  await page.waitForFunction(async () => (await navigator.clipboard.readText()) !== 'nothing copied');
  expectEqual(await clipboardText(), 'Deux bis\nQuatre', 'clipboard after an edit');

  // A list shows the label of its values ("Bloquée" for BLOCKED): what a cell shows can be pasted and filled.
  step = 'records: paste and fill a list value by the label the cells show';
  const taskStates = () => page.$$eval(`${taskRows} td[data-column="status"]`, (cells) => cells.map((td) => td.textContent.trim()));
  await setClipboard('Bloquée');
  await page.click(cell(0, 'status', TASKS));
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Bloquée', cell(0, 'status', TASKS));
  await selectRange([0, 'status'], [2, 'status'], TASKS);
  await page.keyboard.press('Control+D');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Bloquée', cell(2, 'status', TASKS));
  expectEqual((await taskStates()).slice(0, 3), ['Bloquée', 'Bloquée', 'Bloquée'], 'states after the paste and Ctrl+D');
  await page.keyboard.press('Control+C');
  await page.click(cell(3, 'status', TASKS));
  await page.keyboard.press('Control+V');
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Bloquée', cell(3, 'status', TASKS));

  step = 'records: fit a column of pills to its content';
  await headerMenu('status', 'autoFit', TASKS);
  await page.waitForTimeout(100);
  const cut = await page.$$eval(`${taskRows} td[data-column="status"]`, (cells) => cells
    .flatMap((td) => [td, ...td.querySelectorAll('*')])
    .filter((node) => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible')
    .map((node) => `${node.className}: ${node.scrollWidth} > ${node.clientWidth}`));
  expectEqual(cut, [], 'pills cut after the fit');
  await shot('7-records');

  step = 'performance: render 50,000 rows x 200 columns';
  await page.evaluate(() => { location.hash = '#/dev/grid'; });
  await page.waitForSelector(`${LAB} tbody tr[data-row-id]`);
  const render = await page.evaluate(async ({ rows }) => {
    const button = Array.from(document.querySelectorAll('[data-testid="grid-lab"] [role="radio"], [data-testid="grid-lab"] button')).find((node) => /50.?000/.test(node.textContent ?? ''));
    const start = performance.now();
    button.click();
    for (;;) {
      await new Promise((done) => requestAnimationFrame(done));
      if (document.querySelector('[data-testid="grid-count"]')?.textContent?.replace(/\D/g, '') === String(rows)) break;
      if (performance.now() - start > 20000) throw new Error('the stress table did not show');
    }
    await new Promise((done) => requestAnimationFrame(done));
    return performance.now() - start;
  }, STRESS);
  const cells = await page.locator(`${LAB} td`).count();
  const drawnRows = await page.locator(`${LAB} tbody tr[data-row-id]`).count();
  const size = await page.evaluate((grid) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    return { height: scroller.scrollHeight, width: scroller.scrollWidth, view: scroller.clientHeight };
  }, LAB);
  if (size.height < STRESS.rows * 20 || size.width < STRESS.cols * 48) throw new Error(`the scroll area does not span the table: ${JSON.stringify(size)}`);

  step = 'performance: scroll';
  const scroll = (axis, delta) => page.evaluate(async ({ grid, axis: along, delta: by, frames }) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    const times = [];
    await new Promise((done) => requestAnimationFrame(done));
    let last = performance.now();
    for (let index = 0; index < frames; index++) {
      scroller[along] += by;
      await new Promise((done) => requestAnimationFrame(done));
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    times.sort((a, b) => a - b);
    const at = (share) => times[Math.min(times.length - 1, Math.floor(times.length * share))];
    return { median: at(0.5), p95: at(0.95), max: times[times.length - 1], position: scroller[along] };
  }, { grid: LAB, axis, delta, frames: FRAMES });
  const vertical = await scroll('scrollTop', 510);
  const firstRow = Number(await page.getAttribute(`${LAB} tbody tr[data-row-id]`, 'data-row-id'));
  if (!(firstRow > 1000)) throw new Error(`after scrolling down the rows drawn should be far from the top, first is ${firstRow}`);
  const horizontal = await scroll('scrollLeft', 180);
  const lastHeader = (await headerOrder()).pop();
  if (!/^c\d+$/.test(lastHeader) || Number(lastHeader.slice(1)) < 100) throw new Error(`after scrolling right the columns drawn should be far from the left, last is ${lastHeader}`);
  const cellsWhileScrolled = await page.locator(`${LAB} td`).count();
  await shot('8-stress');

  step = 'performance: jump to the last cell, sort 50,000 rows';
  await page.evaluate((grid) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
  }, LAB);
  await page.waitForSelector(cell(0, 'name'));
  await page.click(cell(0, 'name'));
  const jumpStart = Date.now();
  await page.keyboard.press('Control+End');
  await page.waitForSelector(`${LAB} td[data-r="${STRESS.rows - 1}"].grid__cell--active`);
  const jump = Date.now() - jumpStart;
  await page.keyboard.press('Control+Home');
  await page.waitForSelector(`${cell(0, 'id')}.grid__cell--active`);
  if ((await page.evaluate((grid) => document.querySelector(`${grid} .grid__scroll`).scrollLeft, LAB)) !== 0) throw new Error('Ctrl+Home did not bring the columns back to their start');
  const sortStart = Date.now();
  await page.click(`${header('name')} .grid__title`);
  await page.click(`${header('name')} .grid__title`);
  await page.waitForSelector(`${header('name')}[aria-sort="descending"]`);
  await toTop();
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Item 50000', cell(0, 'name'));
  const sort = Date.now() - sortStart;

  const round = (value) => Math.round(value * 10) / 10;
  const numbers = {
    rows: STRESS.rows, columns: STRESS.cols, renderMs: round(render), rowsDrawn: drawnRows, cellsDrawn: cells, cellsDrawnScrolled: cellsWhileScrolled,
    verticalFrameMs: { median: round(vertical.median), p95: round(vertical.p95), max: round(vertical.max) },
    horizontalFrameMs: { median: round(horizontal.median), p95: round(horizontal.p95), max: round(horizontal.max) },
    jumpToLastCellMs: jump, sortTwiceMs: sort,
  };
  console.log(`smoke:grid: performance ${JSON.stringify(numbers)}`);
  const slow = [];
  if (render > LIMITS.renderMs) slow.push(`render ${round(render)} ms > ${LIMITS.renderMs}`);
  if (Math.max(cells, cellsWhileScrolled) > LIMITS.cells) slow.push(`${Math.max(cells, cellsWhileScrolled)} cells drawn > ${LIMITS.cells}`);
  for (const [name, frames] of [['vertical', vertical], ['horizontal', horizontal]]) {
    if (frames.median > LIMITS.frameMedianMs) slow.push(`${name} scroll median frame ${round(frames.median)} ms > ${LIMITS.frameMedianMs}`);
    if (frames.p95 > LIMITS.frameP95Ms) slow.push(`${name} scroll p95 frame ${round(frames.p95)} ms > ${LIMITS.frameP95Ms}`);
  }
  if (jump > LIMITS.jumpMs) slow.push(`jump to the last cell ${jump} ms > ${LIMITS.jumpMs}`);
  if (sort > LIMITS.sortMs) slow.push(`sort ${sort} ms > ${LIMITS.sortMs}`);
  if (slow.length > 0) throw new Error(`too slow: ${slow.join('; ')}`);

  step = 'no error on the way';
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:grid: ok (range selection and status bar, type to replace, fill handle series, copy as TSV and HTML, 2 x 2 pasted onto 4 x 4,'
    + ' refused cell reported, sort, filters by values and by condition, column reorder, hide and freeze, groups, XLSX and CSV export;'
    + ' records: multi-cell paste undone and redone as one step, Ctrl+D, sort, clipboard after an edit, list labels pasted and filled,'
    + ' pills fitted; 50,000 x 200 within the limits)');
} catch (error) {
  console.error(`smoke:grid: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
