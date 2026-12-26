// A leg of smoke:grid (architecture § 8 bis B, to the letter): EVERY table of the application is the
// one shared grid, so the same checklist is played on the views of both packs - matrix, tree, Gantt,
// agenda, milestones, budget pivot, variance report, lists of records, referentials, import preview,
// tables of settings. On each: multi-range selection, status-bar aggregates, the keyboard of a
// spreadsheet, copy as TSV and HTML, sort, filter by values and by condition, find, hide / show /
// freeze / reorder / resize columns, grouping where it is offered, a conditional-formatting rule,
// XLSX and CSV export, and the arrangement kept for the user when he comes back. Where cells are
// written: one cell pasted onto many, a block tiled, the fill handle continuing a series, each undone.
import { testId } from './smoke-kit.mjs';

const CLIPBOARD = ['clipboard-read', 'clipboard-write'];
const TASKS = 'Projet\tTitre\tStatut\tÉchéance\nCH1\tFondations\tEn cours\t2027-03-01\nCH1\tCharpente\t\t2027-04-15\nZZ9\tFantôme\t\t\n';

/** The views of a pack the checklist is played on: where they are, their grid, and the column written where cells are. */
const STATIONS = {
  generic: (project) => [
    { name: 'tree of tasks', hash: `${project}/tasks`, grid: 'grid-workItem', edit: { column: 'title', series: true } },
    { name: 'list of phases', hash: `${project}/phases`, grid: 'grid-phase', reload: true },
    { name: 'Gantt', hash: `${project}/gantt`, grid: 'gantt-grid' },
    { name: 'agenda', hash: `${project}/agenda`, grid: 'agenda-grid' },
    { name: 'budget pivot', hash: `${project}/budget`, grid: 'grid-pivot' },
    { name: 'variance report', hash: `${project}/budgetVariance`, grid: 'variance-grid-commitments' },
    { name: 'portfolio matrix', hash: `${project}/portfolio`, grid: 'grid-matrix-portfolio' },
    { name: 'documents', hash: `${project}/documents`, grid: 'grid-document' },
    { name: 'referential', hash: '#/referentials/person', grid: 'grid-person', reload: true },
    { name: 'templates', hash: '#/templates', grid: 'grid-phaseTemplate' },
    { name: 'names of the configuration', hash: '#/configuration/labels', grid: 'labels', edit: { column: 'current', series: false } },
    { name: 'import preview', grid: 'import-lines', wizard: true },
  ],
  tracker: (project) => [
    { name: 'PN Level Schedule (matrix)', hash: `${project}/pnSchedule`, grid: 'grid-matrix-line' },
    { name: 'Gantt Chart', hash: `${project}/gantt`, grid: 'gantt-grid' },
    { name: 'Agenda', hash: `${project}/agenda`, grid: 'agenda-grid' },
    { name: 'Milestones', hash: `${project}/milestones`, grid: 'checkpoints-grid' },
    { name: 'Activity Tree', hash: `${project}/activityTree`, grid: 'grid-activity' },
    { name: 'Budget pivot', hash: `${project}/budget`, grid: 'grid-pivot' },
    { name: 'Budget Variance', hash: `${project}/budgetVariance`, grid: 'variance-grid-lines', reload: true },
    { name: 'Documents', hash: `${project}/documents`, grid: 'grid-externalRef' },
    { name: 'referential of activity types', hash: '#/referentials/activityType', grid: 'grid-activityType' },
    { name: 'records of parts', hash: '#/settings/records/part', grid: 'grid-part' },
    { name: 'options of the configuration', hash: '#/configuration/options/variance', grid: 'options' },
    { name: 'names of the configuration', hash: '#/configuration/labels', grid: 'labels', edit: { column: 'current', series: false } },
    { name: 'keyboard shortcuts', hash: '#/preferences/shortcuts', grid: 'shortcuts', reload: true },
  ],
};

/** The checklist on one grid. Returns what was played, for the summary. */
async function checklist(page, station, played) {
  const G = testId(station.grid);
  const fail = (message) => { throw new Error(`${station.name}: ${message}`); };
  const within = (id) => `${G} ${testId(id)}`;
  const cell = (row, column) => `${G} td[data-r="${row}"][data-column="${column}"]`;
  const header = (column) => `${G} thead th[data-column="${column}"]`;
  const headers = () => page.$$eval(`${G} thead tr:last-child th[data-column]`, (cells) => cells.map((th) => th.dataset.column));
  const rowCount = () => page.locator(`${G} tbody tr[data-row-id]`).count();
  const headerMenu = async (column, command) => {
    await page.click(header(column), { button: 'right' });
    const line = page.locator(`[role="menu"] [data-command="${command}"]`);
    if ((await line.count()) === 0 || (await line.getAttribute('aria-disabled')) === 'true') { await page.keyboard.press('Escape'); return false; }
    await line.click();
    return true;
  };
  // The grid keeps the active record in sight when a filter leaves: the checklist goes back to the first rows.
  const toTop = async () => {
    await page.evaluate((grid) => { const scroller = document.querySelector(`${grid} .grid__scroll`); if (scroller) scroller.scrollTop = 0; }, G);
    await page.waitForSelector(`${G} td[data-r="0"]`);
  };
  const selected = () => page.locator(`${G} td.grid__cell--selected, ${G} td.grid__cell--active`).count();
  const did = (feature) => { (played[feature] ??= []).push(station.name); };

  await page.waitForSelector(`${G} thead th[data-column]`);
  const columns = (await headers()).slice(0, 4);
  if (columns.length < 2) fail(`needs two columns in sight, found ${columns.join(', ')}`);
  const [first, second] = columns;
  const rows = await rowCount();

  if (rows > 0) {
    // The keyboard of a spreadsheet: arrows move the active cell, Shift extends, Ctrl+A takes everything.
    await page.click(cell(0, first));
    await page.keyboard.press('ArrowRight');
    if ((await page.getAttribute(`${G} td.grid__cell--active`, 'data-column')) !== second) fail('the right arrow does not move the active cell to the next column');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowRight');
    if ((await selected()) !== 2) fail(`Shift+arrow should select two cells, ${await selected()} are`);
    did('keyboard');
    // Several ranges: Ctrl+click adds to the selection; the status bar adds up what is selected.
    await page.click(cell(0, first));
    await page.click(cell(0, second), { modifiers: ['Control'] });
    if ((await selected()) < 2) fail('Ctrl+click does not add a second range to the selection');
    await page.keyboard.press('Control+a');
    // The whole table selected is drawn by its outline: the top edge runs over every column in sight.
    if ((await page.locator(`${G} tbody td.grid__cell--et`).count()) < 2) fail('Ctrl+A does not select the cells of the table');
    await page.waitForSelector(within('grid-aggregates'), { state: 'attached' }).catch(() => fail('no status bar with the aggregates of the selection'));
    await page.waitForFunction((at) => /\d/.test(document.querySelector(at)?.textContent ?? ''), within('grid-aggregates')).catch(() => fail('the status bar adds nothing up for the selection'));
    did('selection and aggregates');
    // Copy: tab-separated text and an HTML table, as a spreadsheet expects.
    await page.click(cell(0, first));
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Control+c');
    const flavours = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      const read = async (type) => { for (const item of items) if (item.types.includes(type)) return (await item.getType(type)).text(); return ''; };
      return { text: await read('text/plain'), html: await read('text/html') };
    });
    if (!flavours.text.includes('\t')) fail(`two cells copied should be separated by a tab: ${JSON.stringify(flavours.text)}`);
    if (!/<table/i.test(flavours.html)) fail('the copy carries no HTML table');
    did('copy TSV + HTML');
  }

  // Sort from the header, announced by the header.
  let sorted = '';
  for (const column of columns) {
    await page.click(`${header(column)} .grid__title`);
    if ((await page.getAttribute(header(column), 'aria-sort')) === 'ascending') { sorted = column; break; }
  }
  if (!sorted) fail('no column in sight sorts from its header');
  did('sort');
  // The arrangement is kept for the user: leave the view, come back, the sort is still there.
  if (station.hash) {
    await page.evaluate(() => { location.hash = '#/dashboard'; });
    await page.waitForFunction((at) => document.querySelector(at) === null, G);
    await page.evaluate((hash) => { location.hash = hash; }, station.hash);
    await page.waitForSelector(header(sorted));
    await page.waitForFunction((at) => document.querySelector(at)?.getAttribute('aria-sort') === 'ascending', header(sorted)).catch(() => fail('the sort is not kept when the user comes back to the view'));
    did('arrangement kept');
    // ... and after the page is loaded again: the arrangement is the user's, kept with his profile.
    if (station.reload) {
      await page.waitForFunction(() => document.querySelector('[data-testid="save-state"]')?.getAttribute('data-state') !== 'saving').catch(() => {});
      await page.waitForTimeout(400);
      await page.reload();
      await page.waitForSelector(header(sorted));
      await page.waitForFunction((at) => document.querySelector(at)?.getAttribute('aria-sort') === 'ascending', header(sorted)).catch(() => fail('the sort is not kept when the page is loaded again'));
      did('arrangement kept after a reload');
    }
  }
  await page.click(`${header(sorted)} .grid__title`);
  if ((await page.getAttribute(header(sorted), 'aria-sort')) !== 'descending') fail('a second click does not sort descending');
  await page.click(`${header(sorted)} .grid__title`);

  // Filter: by values, then by a condition; the status bar counts and clears.
  if (rows > 0) {
    await page.hover(header(first));
    await page.click(`${header(first)} .grid__filter-btn`);
    await page.waitForSelector(testId('grid-filter-panel'));
    const values = page.locator(`${testId('grid-filter-panel')} [data-filter-value]`);
    if ((await values.count()) === 0) fail('the filter of a column lists no value');
    // One value kept among several is a filter; a column that holds one value only has nothing to choose.
    if ((await values.count()) > 1) {
      await page.click(`${testId('grid-filter-panel')} [data-filter-all]`);
      await values.first().click();
      await page.keyboard.press('Escape');
      await page.waitForSelector(within('grid-clear-filters')).catch(() => fail('a filter by value is not said by the status bar'));
      if ((await rowCount()) > rows) fail('a filter by value shows more rows');
      await page.click(within('grid-clear-filters'));
      did('filter by values');
    } else await page.keyboard.press('Escape');
    if (!(await headerMenu(first, 'filter'))) fail('the menu of a header does not offer its filter');
    await page.click(`${testId('grid-filter-panel')} >> text=Condition`);
    await page.selectOption(`${testId('grid-filter-panel')} [data-filter-op="0"]`, 'notBlank');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await page.waitForSelector(within('grid-clear-filters')).catch(() => fail('a filter by condition is not said by the status bar'));
    await page.click(within('grid-clear-filters'));
    await page.waitForSelector(within('grid-clear-filters'), { state: 'detached' });
    did('filter by condition');
    await toTop();

    // Find, from the keyboard.
    await page.click(cell(0, first));
    await page.keyboard.press('Control+f');
    await page.waitForSelector(within('grid-find-input')).catch(() => fail('Ctrl+F does not open the search of the table'));
    // A word of the first cell (a cell of a tree also holds its toggle, which is not text to look for).
    const sought = ((await page.innerText(cell(0, first))).match(/[\p{L}\p{N}]{2,}/u) ?? [''])[0].slice(0, 6);
    if (sought) {
      await page.fill(within('grid-find-input'), sought);
      await page.waitForFunction((at) => /\d/.test(document.querySelector(at)?.textContent ?? ''), within('grid-find-status')).catch(() => fail(`the search does not count the cells that hold "${sought}"`));
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector(within('grid-find-input'), { state: 'detached' });
    did('find');
  }

  // Columns: hidden and shown again, frozen, resized, reordered.
  if (rows > 0) await toTop();
  const before = await headers();
  if (!(await headerMenu(second, 'hide'))) fail('the menu of a header does not offer to hide its column');
  await page.waitForSelector(header(second), { state: 'detached' });
  if ((await page.locator(within('grid-columns-open')).count()) > 0) await page.click(within('grid-columns-open'));
  else {
    await page.click(header(first), { button: 'right' });
    await page.keyboard.press('Escape');
    await page.click(`${G} .grid__scroll`, { button: 'right', position: { x: 40, y: 60 } });
    await page.click('[role="menu"] [data-command="columns"]');
  }
  await page.click(`${testId('grid-columns-panel')} [data-column-shown="${second}"]`);
  // A rule of conditional formatting is written for the view, then removed.
  await page.click(`${testId('grid-columns-panel')} ${testId('grid-rule-add')}`);
  const rule = await page.getAttribute(`${testId('grid-format-rules')} [data-rule]`, 'data-rule').catch(() => fail('no conditional-formatting rule can be added'));
  await page.click(`[data-rule-remove="${rule}"]`);
  did('conditional formatting');
  await page.keyboard.press('Escape');
  await page.waitForSelector(header(second));
  const frozenBefore = await page.$$eval(`${G} thead tr:last-child th.grid__cell--frozen[data-column]`, (cells) => cells.map((th) => th.dataset.column));
  if (!(await headerMenu(second, 'freeze'))) fail('the menu of a header does not offer to freeze its column');
  await page.waitForSelector(`${G} thead tr:last-child th.grid__cell--frozen[data-column="${second}"]`).catch(() => fail('the column asked is not frozen'));
  if (frozenBefore.length === 0) await headerMenu(second, 'unfreeze');
  else await headerMenu(frozenBefore[frozenBefore.length - 1], 'freeze');
  const widthOf = async (column) => (await page.locator(header(column)).boundingBox()).width;
  const wide = await widthOf(first);
  const grip = await page.locator(`${G} thead [data-resize="${first}"]`).boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 40, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.up();
  if (Math.abs((await widthOf(first)) - wide - 40) > 6) fail(`dragging the edge of a header by 40 px resizes it by ${(await widthOf(first)) - wide}`);
  // Reorder: of two columns that scroll (a frozen one stays in its block), the second is dragged before the first.
  // A header is dragged where it is in sight (the table of the Gantt shares the width with the chart).
  const sight = await page.locator(`${G} .grid__scroll`).boundingBox();
  const free = (await headers()).filter((id) => !frozenBefore.includes(id));
  const [target, dragged] = free;
  const from = dragged ? await page.locator(`${header(dragged)} .grid__title`).boundingBox() : null;
  if (from && from.x + 12 < sight.x + sight.width - 8) {
    const to = await page.locator(header(target)).boundingBox();
    await page.mouse.move(from.x + 12, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 6, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    const moved = await headers();
    if (moved.indexOf(dragged) > moved.indexOf(target)) fail(`"${dragged}" dragged before "${target}" stays after it: ${moved.slice(0, 6).join(', ')}`);
    did('reorder columns');
  }
  if (before.length !== (await headers()).length) fail('the columns shown changed after hide and show');
  did('hide, show, freeze, resize columns');

  // Grouping where it makes sense: a flat list; a tree, a pivot or a report keeps its outline.
  if (rows > 0 && await headerMenu(first, 'group')) {
    await page.waitForSelector(`${G} tr[data-group]`).catch(() => fail('grouping by a column shows no group row'));
    await headerMenu(first, 'group');
    await page.waitForSelector(`${G} tr[data-group]`, { state: 'detached' });
    did('grouping');
  }

  // Export of what is displayed, in both formats.
  for (const format of ['xlsx', 'csv']) {
    await page.click(within('grid-export')).catch(() => fail('no export in the status bar'));
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(`[role="menu"] [data-command="${format}"]`)]);
    // The file is named by the download, or by the note that says where it was saved.
    const named = download.suggestedFilename().endsWith(`.${format}`)
      || await page.waitForFunction((ending) => (document.querySelector('.toasts')?.textContent ?? '').includes(ending), `.${format}`, { timeout: 3000 }).then(() => true, () => false);
    if (!named) fail(`exported as ${download.suggestedFilename()}, and no note names a .${format} file`);
  }
  did('XLSX and CSV export');

  // Where cells are written: one cell onto many, a block tiled, the fill handle; each is ONE gesture, undone.
  if (station.edit && rows >= 6) {
    await toTop();
    const column = station.edit.column;
    const read = async (indexes) => { const texts = []; for (const index of indexes) texts.push((await page.innerText(cell(index, column))).trim()); return texts; };
    const expect = async (indexes, wanted, what) => {
      await page.waitForFunction(({ at, texts }) => texts.every((text, index) => (document.querySelector(at[index])?.textContent ?? '').trim() === text), { at: indexes.map((index) => cell(index, column)), texts: wanted })
        .catch(async () => fail(`${what}: expected ${JSON.stringify(wanted)}, found ${JSON.stringify(await read(indexes))}`));
    };
    const original = await read([0, 1, 2, 3, 4, 5]);
    await page.click(cell(0, column));
    await page.keyboard.type('Lot 1');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Lot 2');
    await page.keyboard.press('Enter');
    await expect([0, 1], ['Lot 1', 'Lot 2'], 'typed cells');
    // One cell pasted onto three.
    await page.click(cell(0, column));
    await page.keyboard.press('Control+c');
    await page.click(cell(2, column));
    await page.click(cell(4, column), { modifiers: ['Shift'] });
    await page.keyboard.press('Control+v');
    await expect([2, 3, 4], ['Lot 1', 'Lot 1', 'Lot 1'], 'one cell pasted onto three');
    // A block of two tiled over four.
    await page.click(cell(0, column));
    await page.click(cell(1, column), { modifiers: ['Shift'] });
    await page.keyboard.press('Control+c');
    await page.click(cell(2, column));
    await page.click(cell(5, column), { modifiers: ['Shift'] });
    await page.keyboard.press('Control+v');
    await expect([2, 3, 4, 5], ['Lot 1', 'Lot 2', 'Lot 1', 'Lot 2'], 'a block of two tiled over four');
    let gestures = 4;
    if (station.edit.series) {
      await page.click(cell(0, column));
      await page.click(cell(1, column), { modifiers: ['Shift'] });
      const handle = await page.locator(`${G} [data-fill-handle]`).boundingBox();
      const target = await page.locator(cell(3, column)).boundingBox();
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
      await page.mouse.up();
      await expect([2, 3], ['Lot 3', 'Lot 4'], 'the fill handle continuing a series');
      gestures += 1;
      did('fill handle with a series');
    }
    await page.click(cell(0, first));
    for (let undone = 0; undone < gestures; undone++) await page.keyboard.press('Control+z');
    await expect([0, 1, 2, 3, 4, 5], original, `${gestures} gestures undone one by one`);
    did('paste one onto many, block tiling, undo');
  }
}

/** Plays the checklist on the views of both packs; the caller owns the browser and gathers the problems. */
export async function gridViews({ browser, url, problems, step }) {
  const summary = [];
  for (const pack of ['generic', 'tracker']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: pack === 'generic' ? 'fr-FR' : 'en-US', acceptDownloads: true, permissions: CLIPBOARD });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => problems.push(`page error (${pack}): ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error (${pack}): ${message.text()}`); });
    step(`${pack}: a workspace with its demonstration`);
    await page.goto(url);
    await page.click(testId(`first-run-${pack}`));
    await page.waitForSelector(testId('projects-page'));
    const run = async (typed, id) => {
      await page.keyboard.press('Control+K');
      await page.waitForSelector(testId('palette'));
      await page.keyboard.type(typed);
      await page.click(`[data-palette-id="command:${id}"]`);
    };
    if (pack === 'generic') await run('démonstration', 'workspace.demo');
    else {
      await page.click(testId('open-menu'));
      await page.click(`${testId('surface-menu')} [role="tab"]:text-is("Setup")`);
      await page.click(testId('control-Set_DemoWorkbook'));
      await page.click(`${testId('dialog-message')} [data-answer="ok"], ${testId('dialog-report')} [data-answer="ok"]`);
    }
    await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`);
    const project = `#/projects/${await page.getAttribute(`${testId('grid-project')} tbody tr[data-row-id]`, 'data-row-id')}`;
    const played = {};
    const stations = STATIONS[pack](project);
    for (const station of stations) {
      step(`${pack}: the checklist of the shared grid on "${station.name}"`);
      if (station.wizard) {
        await run('Importer', 'imports.open');
        await page.waitForSelector(testId('import-wizard'));
        await page.fill(testId('import-paste'), TASKS);
        await page.click(testId('import-use-paste'));
        await page.click(testId('import-next'));
        await page.waitForSelector(testId('import-mapping'));
        await page.click(testId('import-next'));
      } else await page.evaluate((hash) => { location.hash = hash; }, station.hash);
      await page.waitForSelector(testId(station.grid));
      await checklist(page, station, played);
      if (station.wizard) {
        await page.click(`${testId('import-wizard')} .dialog__footer .btn:first-child`);
        await page.waitForSelector(testId('import-wizard'), { state: 'detached' });
      }
    }
    for (const feature of ['sort', 'hide, show, freeze, resize columns', 'conditional formatting', 'XLSX and CSV export']) {
      if ((played[feature] ?? []).length !== stations.length) throw new Error(`${pack}: "${feature}" was played on ${(played[feature] ?? []).length} of ${stations.length} views`);
    }
    for (const feature of ['selection and aggregates', 'copy TSV + HTML', 'filter by condition', 'find', 'arrangement kept', 'reorder columns']) {
      if ((played[feature] ?? []).length < 8) throw new Error(`${pack}: "${feature}" was played on ${(played[feature] ?? []).length} views only (${(played[feature] ?? []).join(', ')})`);
    }
    for (const feature of ['filter by values', 'grouping']) {
      if ((played[feature] ?? []).length < 5) throw new Error(`${pack}: "${feature}" was played on ${(played[feature] ?? []).length} views only (${(played[feature] ?? []).join(', ')})`);
    }
    for (const feature of ['paste one onto many, block tiling, undo', 'arrangement kept after a reload']) {
      if ((played[feature] ?? []).length < 1) throw new Error(`${pack}: "${feature}" was played on no view`);
    }
    summary.push(`${pack}: ${stations.length} views (${Object.entries(played).map(([feature, names]) => `${feature} ×${names.length}`).join(', ')})`);
    await context.close();
  }
  return summary;
}
