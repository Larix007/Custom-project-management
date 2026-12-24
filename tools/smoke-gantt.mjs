// End-to-end smoke test of the Gantt chart, on both packs.
// Generic workspace with the demonstration: the chart of the project draws its
// rows (project, phases, tasks, nested tasks), its bars, links, gates and today
// line; zoom by buttons, scale and Ctrl+wheel; a bar is moved by the keyboard
// and by dragging (preview of the dates that follow, ONE gesture, Undo), two
// tasks are linked by dragging; a click opens the record; settings, scope, table
// alternative, SVG and PNG export; the state of the view is kept. Then the same
// workspace grown to 5,000 tasks: display, vertical and horizontal scroll and
// zoom are measured. Then a Tracker workspace: its chart in its own words.
// Run after a build: npm run build && node tools/smoke-gantt.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-gantt: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const VOLUME = 5000;
// Ceilings of the measures, wide enough for a loaded machine; the usual figures are printed.
const LIMITS = { show: 6000, frame: 50, zoom: 1500 };
const testId = (id) => `[data-testid="${id}"]`;
const VIEW = testId('gantt-view');
const BODY = testId('gantt-body');
const TIME = testId('gantt-timeline');
const work = mkdtempSync(join(tmpdir(), 'jalons-gantt-'));

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const open = async (locale = 'fr-FR') => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1, locale, acceptDownloads: true });
    const next = await context.newPage();
    next.setDefaultTimeout(15_000);
    next.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
    next.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
    await next.goto(url);
    return next;
  };
  const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  const textOf = async (selector) => (await page.innerText(selector)).replace(/\s+/g, ' ').trim();
  const expectText = async (selector, text) => {
    const shown = await textOf(selector);
    if (!shown.includes(text)) throw new Error(`expected "${text}" in ${selector}, found "${shown}"`);
  };
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  /** Runs a command from the palette, as a user who types its name. */
  const command = async (typed, id) => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector(testId('palette'));
    // The keys go to the field of the palette, never to the control that had the focus behind it.
    await page.waitForFunction((field) => document.activeElement?.matches(field) === true, testId('palette-input'));
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  const zoom = async () => Number(await page.getAttribute(TIME, 'data-zoom'));
  const count = (selector) => page.locator(selector).count();
  /** The box of the bar of the row whose label is given, in the page. */
  const rowIdOf = (label) => page.evaluate(([grid, name]) => {
    const row = [...document.querySelectorAll(`${grid} tbody tr[data-row-id]`)].find((candidate) => candidate.querySelector('td[data-column="item"]')?.textContent?.trim().endsWith(name));
    return row?.getAttribute('data-row-id') ?? null;
  }, [testId('gantt-grid'), label]);
  const barOf = async (label) => {
    const id = await rowIdOf(label);
    check(id, `no row "${label}" in the table of the chart`);
    const box = await page.locator(`${BODY} [data-row="${id}"][data-part="bar"]`).first().boundingBox();
    check(box, `no bar for "${label}"`);
    return { id, ...box };
  };
  /** Scrolls the time axis until the bar of this row stands 400 px from its left edge. */
  const reveal = async (label) => {
    for (let pass = 0; pass < 4; pass += 1) {
      const box = await barOf(label);
      const moved0 = await page.locator(TIME).evaluate((element, x) => {
        const by = Math.round(x - element.getBoundingClientRect().left - 400);
        const was = element.scrollLeft;
        element.scrollLeft += by;
        return element.scrollLeft - was;
      }, box.x);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      if (Math.abs(moved0) < 2) break;
    }
    return barOf(label);
  };
  const dueOf = (label) => page.evaluate(([grid, name]) => {
    const row = [...document.querySelectorAll(`${grid} tbody tr[data-row-id]`)].find((candidate) => candidate.querySelector('td[data-column="item"]')?.textContent?.trim().endsWith(name));
    return row?.querySelector('td[data-column="end"]')?.textContent?.trim() ?? '';
  }, [testId('gantt-grid'), label]);
  const openGantt = async (tab) => {
    await page.click(`.page__tabs [role="tab"] >> text=${tab}`);
    await page.waitForSelector(VIEW);
    await page.waitForSelector(`${BODY} [data-part="bar"]`);
  };

  // ------------------------------------------------------------------ generic pack
  step = 'a generic workspace with the demonstration, its project opened on the Gantt tab';
  page = await open();
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await command('démonstration', 'workspace.demo');
  await page.waitForSelector(`${testId('toast')} >> text=Démonstration`);
  await saved();
  await page.evaluate(() => { location.hash = '#/projects/P-DEMO/gantt'; });
  await page.waitForSelector(VIEW);
  await page.waitForSelector(`${BODY} [data-part="bar"]`);

  step = 'rows, bars, links, gates, today line, information line and legend';
  const tasks = Number(await page.getAttribute(VIEW, 'data-count'));
  check(tasks >= 5, `the chart counts ${tasks} open tasks, at least 5 expected`);
  await expectText(testId('gantt-info'), 'Périmètre : ATLAS - Refonte du portail client');
  await expectText(testId('gantt-info'), 'Semaines');
  await expectText(testId('gantt-info'), `${tasks} éléments`);
  await expectText(testId('gantt-legend'), 'En retard');
  check((await page.getAttribute(TIME, 'data-scale')) === 'week', 'the chart does not open on the weekly scale of the pack');
  check((await count(`${BODY} [data-part="bar"]`)) >= tasks, 'a bar is missing');
  check((await count(`${BODY} [data-part="marker"]`)) >= 1, 'the gates of the project are not drawn');
  check((await count(`${BODY} [data-part="today"]`)) === 1, 'the today line is not drawn');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--stage`)) >= 1, 'the phases have no row');

  step = 'zoom: buttons, scale, Ctrl+wheel, fit';
  const before = await zoom();
  await page.click(testId('gantt-zoom-in'));
  await page.waitForFunction(([selector, was]) => Number(document.querySelector(selector).dataset.zoom) > was, [TIME, before]);
  await page.click(`${VIEW} [role="radio"] >> text=Mois`).catch(() => page.click(`${VIEW} button >> text=Mois`));
  await page.waitForSelector(`${TIME}[data-scale="month"]`);
  await expectText(testId('gantt-info'), 'Mois');
  const monthly = await zoom();
  const timeBox = await page.locator(TIME).boundingBox();
  await page.mouse.move(timeBox.x + 300, timeBox.y + 200);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -240);
  await page.keyboard.up('Control');
  await page.waitForFunction(([selector, was]) => Number(document.querySelector(selector).dataset.zoom) > was, [TIME, monthly]);
  await page.click(testId('gantt-fit'));
  await page.waitForFunction(([selector, body]) => {
    const host = document.querySelector(selector).getBoundingClientRect();
    const bars = [...document.querySelectorAll(`${body} [data-part="bar"]`)].map((bar) => bar.getBoundingClientRect());
    return bars.length > 0 && bars.every((bar) => bar.left >= host.left - 1 && bar.right <= host.right + 1);
  }, [TIME, BODY]);
  await page.click(`${VIEW} [role="radio"] >> text=Semaines`).catch(() => page.click(`${VIEW} button >> text=Semaines`));
  await page.waitForSelector(`${TIME}[data-scale="week"]`);

  step = 'hover: the tooltip of a bar';
  // Two open, dated tasks of the demonstration that nothing links yet.
  const moved = 'Plan de tests';
  const first = 'Architecture technique';
  await page.click(testId('gantt-today'));
  let bar = await reveal(moved);
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.waitForSelector('.gantt__tip:not([hidden])');
  await expectText('.gantt__tip', moved);

  step = 'keyboard: Alt+Right moves the active bar by a day - the preview, then cancel';
  const due = await dueOf(moved);
  await page.focus(TIME);
  const index = await page.evaluate(([grid, id]) => [...document.querySelectorAll(`${grid} tbody tr[data-row-id]`)].findIndex((row) => row.getAttribute('data-row-id') === id), [testId('gantt-grid'), bar.id]);
  // No row is active at first: the first arrow takes the first row.
  for (let down = 0; down <= index; down += 1) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForSelector(testId('gantt-drag'));
  await expectText(testId('gantt-drag'), moved);
  await page.click(testId('gantt-drag-cancel'));
  await page.waitForSelector(testId('gantt-drag'), { state: 'detached' });
  check((await dueOf(moved)) === due, 'cancelling the preview changed the date');

  step = 'drag a bar: the preview, ONE gesture written, Undo takes it back';
  bar = await reveal(moved);
  const pixels = Math.round((await zoom()) * 7);
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2 + pixels / 2, bar.y + bar.height / 2, { steps: 4 });
  await page.mouse.move(bar.x + bar.width / 2 + pixels, bar.y + bar.height / 2, { steps: 4 });
  await page.mouse.up();
  await page.waitForSelector(testId('gantt-drag'));
  await page.click(testId('gantt-drag-apply'));
  await page.waitForSelector(testId('gantt-drag'), { state: 'detached' });
  await page.waitForFunction(([grid, id, was]) => {
    const shown = document.querySelector(`${grid} tr[data-row-id="${id}"] td[data-column="end"]`)?.textContent?.trim();
    return shown !== undefined && shown !== '' && shown !== was;
  }, [testId('gantt-grid'), bar.id, due]);
  const after = await barOf(moved);
  check(Math.abs(after.x - bar.x - pixels) <= 2, `the bar moved by ${after.x - bar.x} px, ${pixels} expected: the chart did not redraw by itself`);
  await saved();
  await page.click(testId('undo'));
  await page.waitForFunction(([grid, id, was]) => document.querySelector(`${grid} tr[data-row-id="${id}"] td[data-column="end"]`)?.textContent?.trim() === was, [testId('gantt-grid'), bar.id, due]);

  step = 'drag from the handle of a bar to another row: a link, drawn at once, undone';
  const links = await count(`${BODY} [data-link]`);
  const from = await barOf(first);
  const to = await barOf(moved);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  const handle = page.locator(`${BODY} [data-row="${from.id}"][data-part="link"]`);
  await handle.waitFor();
  const grip = await handle.boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + 30, (grip.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x + 4, to.y + to.height / 2, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(([body, was]) => document.querySelectorAll(`${body} [data-link]`).length === was + 1, [BODY, links]);
  await page.waitForSelector(`${testId('toast')} >> text=${moved}`);
  await saved();
  await page.click(testId('undo'));
  await page.waitForFunction(([body, was]) => document.querySelectorAll(`${body} [data-link]`).length === was, [BODY, links]);
  await page.click(testId('redo'));
  await page.waitForFunction(([body, was]) => document.querySelectorAll(`${body} [data-link]`).length === was + 1, [BODY, links]);

  step = 'click a bar: the record opens in the drawer';
  bar = await barOf(moved);
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.waitForSelector(testId('drawer'));
  await expectText(testId('drawer'), moved);
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('drawer'), { state: 'detached' });

  step = 'settings: a level of rows removed, kept by the view; a chart without a level is refused';
  const rowsBefore = Number(await page.getAttribute(VIEW, 'data-rows'));
  await command('Réglages du Gantt', 'gantt.settings');
  await page.waitForSelector(testId('gantt-settings'));
  await page.uncheck(testId('gantt-level-stages'));
  await page.click(testId('gantt-settings-ok'));
  await page.waitForSelector(testId('gantt-settings'), { state: 'detached' });
  await page.waitForFunction(([view, was]) => Number(document.querySelector(view).dataset.rows) < was, [VIEW, rowsBefore]);
  check((await count(`${testId('gantt-grid')} tr.gantt__row--stage`)) === 0, 'the phase rows are still drawn');
  await command('Réglages du Gantt', 'gantt.settings');
  await page.waitForSelector(testId('gantt-settings'));
  await page.uncheck(testId('gantt-level-root'));
  await page.uncheck(testId('gantt-level-item'));
  check(await page.isDisabled(testId('gantt-settings-ok')) || (await page.getAttribute(testId('gantt-settings-ok'), 'aria-disabled')) === 'true', 'settings without any level of rows can be saved');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('gantt-settings'), { state: 'detached' });

  step = 'the scope: all projects, then this project again';
  await page.click(`${VIEW} [role="radio"] >> text=Tous les projets`).catch(() => page.click(`${VIEW} button >> text=Tous les projets`));
  await page.waitForFunction((selector) => (document.querySelector(selector)?.textContent ?? '').includes('Périmètre : Tous les projets'), testId('gantt-info'));
  check((await count(`${testId('gantt-grid')} tr.gantt__row--root`)) >= 1, 'no project row in the chart of all projects');
  await page.click(`${VIEW} [role="radio"] >> text=Ce projet`).catch(() => page.click(`${VIEW} button >> text=Ce projet`));
  await page.waitForFunction((selector) => (document.querySelector(selector)?.textContent ?? '').includes('Périmètre : ATLAS'), testId('gantt-info'));

  step = 'the table alternative, and the SVG export';
  await page.click(testId('gantt-table'));
  await page.waitForSelector(TIME, { state: 'detached' });
  await page.waitForSelector(`${testId('gantt-grid')} th[data-column="markers"], ${testId('gantt-grid')} [data-column="state"]`);
  await page.click(testId('gantt-table'));
  await page.waitForSelector(TIME);
  // The button just clicked keeps the focus. Ctrl K hands it to the field of the palette as it shows, before the
  // next key: a space typed at once ("Image SVG") must never press the button behind and bring the table back.
  const focusAfterCtrlK = await page.evaluate(async ([button, palette]) => {
    document.querySelector(button).focus();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true }));
    await new Promise((done) => setTimeout(done, 0));
    return document.querySelector(palette) === null ? 'no palette' : document.activeElement?.getAttribute('data-testid') ?? '';
  }, [testId('gantt-table'), testId('palette')]);
  check(focusAfterCtrlK === 'palette-input', `right after Ctrl K the focus is on "${focusAfterCtrlK}", not in the field of the palette`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('palette'), { state: 'detached' });
  check((await count(TIME)) === 1, 'opening and closing the palette changed the chart');
  const [download] = await Promise.all([page.waitForEvent('download'), command('Image SVG', 'gantt.export.svg')]);
  const svgFile = join(work, 'gantt.svg');
  await download.saveAs(svgFile);
  const svg = readFileSync(svgFile, 'utf8');
  check(svg.startsWith('<svg') && svg.includes('</svg>') && svg.includes(moved.replace(/&/g, '&amp;')), 'the SVG export does not hold the chart');
  const [image] = await Promise.all([page.waitForEvent('download'), command('Image PNG', 'gantt.export.png')]);
  const pngFile = join(work, 'gantt.png');
  await image.saveAs(pngFile);
  const png = readFileSync(pngFile);
  check(png.length > 2000 && png.subarray(1, 4).toString('latin1') === 'PNG', 'the PNG export is not an image');

  step = 'print: the whole chart is laid out for the printer, then removed';
  await page.evaluate(() => { window.printCalls = 0; window.print = () => { window.printCalls += 1; }; });
  await command('Imprimer ou enregistrer', 'gantt.export.print');
  await page.waitForFunction(() => window.printCalls === 1 && document.documentElement.classList.contains('gantt-printing') && document.querySelector('.gantt__print svg') !== null);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.waitForFunction(() => !document.documentElement.classList.contains('gantt-printing') && document.querySelector('.gantt__print') === null);

  step = 'the state of the view survives leaving the tab';
  await page.click(testId('gantt-zoom-in'));
  const kept = await zoom();
  await page.click('.page__tabs [role="tab"] >> text=Tâches');
  await page.waitForSelector(VIEW, { state: 'detached' });
  await openGantt('Gantt');
  check(Math.abs((await zoom()) - kept) < 0.001, 'the zoom of the view was lost');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--stage`)) === 0, 'the levels of the view were lost');

  // ------------------------------------------------------------------ performance: 5,000 bars
  step = `performance: the workspace grown to ${VOLUME} tasks`;
  await saved();
  const [exported] = await Promise.all([page.waitForEvent('download'), command('Exporter', 'workspace.export')]);
  const small = join(work, 'small.jalons.json');
  await exported.saveAs(small);
  const workspace = JSON.parse(readFileSync(small, 'utf8'));
  const sample = workspace.tables.workItem[0];
  const day = (offset) => new Date(Date.UTC(2027, 0, 4) + offset * 86400000).toISOString().slice(0, 10);
  workspace.tables.workItem = Array.from({ length: VOLUME }, (_, n) => ({
    id: `T-V${String(n).padStart(5, '0')}`, _v: 1, createdOn: sample.createdOn, createdBy: sample.createdBy, updatedOn: sample.updatedOn, updatedBy: sample.updatedBy,
    status: sample.status === 'DONE' ? 'TODO' : sample.status, priority: sample.priority, project: sample.project, sort: (n + 1) * 10, title: `Tâche ${n + 1}`,
    phase: workspace.tables.phase[n % workspace.tables.phase.length].id, due: day((n % 250) * 3 + 5), estimate: 1 + (n % 9),
    // Chains of ten tasks: a link every row but one in ten.
    ...(n % 10 !== 0 ? { predecessors: [`T-V${String(n - 1).padStart(5, '0')}`] } : {}),
  }));
  const open0 = workspace.tables._listValue.find((value) => value.list === 'WORK_STATUS' && (value.roles ?? []).includes('open'));
  if (open0) for (const task of workspace.tables.workItem) task.status = open0.value ?? open0.code ?? task.status;
  workspace.tables._savedView = [];
  workspace.history = Array.isArray(workspace.history) ? [] : workspace.history;
  const big = join(work, 'big.jalons.json');
  writeFileSync(big, JSON.stringify(workspace));
  await page.context().close();
  page = await open();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(testId('first-run-import'))]);
  await chooser.setFiles(big);
  await page.waitForSelector(testId('projects-page'), { timeout: 60_000 });

  step = `performance: display ${VOLUME} bars`;
  const show = await page.evaluate(async ({ view, body, volume }) => {
    const start = performance.now();
    location.hash = '#/projects/P-DEMO/gantt';
    for (;;) {
      await new Promise((done) => requestAnimationFrame(done));
      const host = document.querySelector(view);
      if (host && Number(host.dataset.count) === volume && document.querySelector(`${body} [data-part="bar"]`)) break;
      if (performance.now() - start > 60000) throw new Error(`the chart did not show (count ${host?.dataset.count})`);
    }
    return performance.now() - start;
  }, { view: VIEW, body: BODY, volume: VOLUME });
  const drawn = await count(`${BODY} *`);
  check(drawn < 2500, `${drawn} shapes in the page for ${VOLUME} bars: the rows are not virtualised`);

  step = 'performance: scroll';
  const scroll = (selector, axis, delta) => page.evaluate(async ({ selector: target0, axis: along, delta: by }) => {
    const element = document.querySelector(target0);
    const times = [];
    let last = performance.now();
    for (let frame = 0; frame < 60; frame += 1) {
      element[along] += by;
      await new Promise((done) => requestAnimationFrame(done));
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    times.sort((a, b) => a - b);
    return { median: times[Math.floor(times.length / 2)], p95: times[Math.floor(times.length * 0.95)], moved: element[along] };
  }, { selector, axis, delta });
  const vertical = await scroll(`${testId('gantt-grid')} .grid__scroll`, 'scrollTop', 240);
  check(vertical.moved > 0, 'the rows did not scroll');
  const aligned = await page.evaluate(([grid, body]) => {
    // The first row on screen whose bar is drawn: both panes must show it at the same height.
    const host = document.querySelector(`${grid} .grid__scroll`).getBoundingClientRect();
    for (const row of document.querySelectorAll(`${grid} tbody tr[data-row-id].gantt__row--item`)) {
      const a = row.getBoundingClientRect();
      if (a.top < host.top + 40 || a.bottom > host.bottom) continue;
      const bar = document.querySelector(`${body} [data-row="${row.getAttribute('data-row-id')}"][data-part="bar"]`);
      if (!bar) return null;
      const b = bar.getBoundingClientRect();
      return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
    }
    return null;
  }, [testId('gantt-grid'), BODY]);
  check(aligned !== null && aligned <= 3, `after scrolling, a bar is ${aligned} px away from the middle of its row`);
  const horizontal = await scroll(TIME, 'scrollLeft', 160);
  check(horizontal.moved > 0, 'the time axis did not scroll');

  step = 'performance: zoom';
  const zoomTime = await page.evaluate(async ({ time, button }) => {
    const was = document.querySelector(time).dataset.zoom;
    const start = performance.now();
    document.querySelector(button).click();
    for (;;) {
      await new Promise((done) => requestAnimationFrame(done));
      if (document.querySelector(time).dataset.zoom !== was) break;
      if (performance.now() - start > 20000) throw new Error('the zoom did not change');
    }
    return performance.now() - start;
  }, { time: TIME, button: testId('gantt-zoom-out') });
  const worst = Math.max(vertical.median, horizontal.median);
  check(show <= LIMITS.show, `${VOLUME} bars took ${Math.round(show)} ms to show (limit ${LIMITS.show} ms)`);
  check(worst <= LIMITS.frame, `scrolling ${VOLUME} bars: median frame of ${worst.toFixed(1)} ms (limit ${LIMITS.frame} ms)`);
  check(zoomTime <= LIMITS.zoom, `zooming ${VOLUME} bars took ${Math.round(zoomTime)} ms (limit ${LIMITS.zoom} ms)`);
  const measures = `${VOLUME} bars shown in ${Math.round(show)} ms with ${drawn} shapes in the page; scroll frames: rows ${vertical.median.toFixed(1)} ms median / ${vertical.p95.toFixed(1)} ms p95, `
    + `time axis ${horizontal.median.toFixed(1)} / ${horizontal.p95.toFixed(1)} ms; zoom ${Math.round(zoomTime)} ms`;
  await page.context().close();

  // ------------------------------------------------------------------ Tracker pack
  step = 'a Tracker workspace: a project, a PN Level and two dated activities typed in the Schedule';
  page = await open('en-US');
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const tracker = await page.evaluate(() => location.hash.split('/').slice(0, 3).join('/'));
  await page.evaluate(() => { location.hash = '#/settings/records/part'; });
  await page.waitForSelector(testId('records-add'));
  // What is typed as soon as the form shows stays: the form never starts again from its defaults once it is drawn.
  const typedAtOnce = await page.evaluate(async (add) => {
    document.querySelector(add).click();
    await new Promise((done) => setTimeout(done, 0));
    const field = document.querySelector('#form-part-number');
    if (!field) return null;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '0332417130');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((done) => setTimeout(done, 300));
    return document.querySelector('#form-part-number')?.value ?? null;
  }, testId('records-add'));
  if (typedAtOnce === null) await page.fill('#form-part-number', '0332417130');
  else check(typedAtOnce === '0332417130', `the Part Number typed as the form showed was lost: the field holds "${typedAtOnce}"`);
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await page.evaluate((hash) => { location.hash = hash; }, `${tracker}/pnSchedule`);
  await page.click(testId('matrix-add-line'));
  await page.waitForSelector(testId('form-transition'));
  await page.click('#form-transition-part');
  await page.click('[role="option"]:has-text("0332417130")');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-transition'), { state: 'detached' });
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  for (const [column, date] of [['t:LAUNCH_LINK_CR', soon], ['t:LAUNCH_5012_APPROVAL', '2031-03-14']]) {
    const cell = `${testId('grid-matrix-line')} tbody td[data-r="0"][data-column="${column}"]`;
    await page.click(cell);
    await page.keyboard.type(date);
    await page.keyboard.press('Enter');
    await page.waitForFunction(([selector, wanted]) => (document.querySelector(selector)?.textContent ?? '').includes(wanted), [cell, date]);
  }
  await saved();

  step = 'the Gantt Chart of the Tracker: its rows, its bars and its exact wording';
  await openGantt('Gantt Chart');
  await expectText(testId('gantt-info'), 'Scope: P-100 - Alpha | Weekly | Closed activities hidden | 2 activities | As of ');
  await expectText(testId('gantt-legend'), 'Red overdue, yellow within 14 days, blue completed, grey cancelled,');
  await expectText(testId('gantt-legend'), 'red line today');
  await expectText(`${testId('gantt-grid')} thead`, 'Item');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--root`)) === 1, 'the project has no row');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--line`)) === 1, 'the part has no row');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--item`)) === 2, 'the two activities have no row');
  await expectText(`${testId('gantt-grid')} tr.gantt__row--root`, 'P-100 - Alpha');
  await expectText(`${testId('gantt-grid')} tr.gantt__row--line`, '0332417130');
  // The activity due within 14 days is drawn in the "near" yellow of the Tracker.
  const near = await page.evaluate((body) => [...document.querySelectorAll(`${body} [data-part="bar"]`)].map((bar) => (bar.getAttribute('fill') ?? '').toLowerCase()), BODY);
  check(near.includes('#ffffcc'), `no bar in the "near" colour of the Tracker (fills: ${near.join(', ')})`);

  step = 'Gantt Settings... of the Tracker: its captions, saved in ONE gesture that Undo takes back';
  await command('Gantt Settings', 'gantt.settings');
  await page.waitForSelector(testId('gantt-settings'));
  await expectText(testId('gantt-settings'), 'Time scale');
  await expectText(testId('gantt-settings'), 'Task rows');
  await expectText(testId('gantt-settings'), 'Milestones');
  await page.check(testId('gantt-settings-closed'));
  await page.check(testId('gantt-level-markers'));
  await page.click(testId('gantt-settings-ok'));
  await page.waitForSelector(testId('gantt-settings'), { state: 'detached' });
  await expectText(testId('gantt-info'), 'Closed activities shown');
  await expectText(testId('gantt-legend'), "Milestone (its state's colour; orange border: required missing)");
  await saved();

  step = 'Baseline... without any version: the message of the Tracker';
  await command('Baseline...', 'gantt.baseline');
  await page.waitForSelector(testId('gantt-baseline'));
  await expectText(testId('gantt-baseline'), 'P-100');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('gantt-baseline'), { state: 'detached' });
  await page.context().close();

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log(`smoke-gantt: ok (rows, bars, links, gates and today line; zoom, tooltip, keyboard and drag with preview and Undo, link by dragging, drawer, settings, scope, table, SVG, PNG and print; Tracker rows, colours and wording). ${measures}.`);
} catch (error) {
  console.error(`smoke-gantt: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
