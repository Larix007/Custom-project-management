// What the end-to-end scripts share (tools/smoke-*.mjs): where the built single file is, the stage a
// script plays on (one browser, the page in front, the step being played, the problems seen on the
// way) and the gestures every script makes on the application. A long script is cut in legs, each in
// its file: a leg receives the stage and plays its steps on it.
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const testId = (id) => `[data-testid="${id}"]`;

/** The built single file; the script ends at once when it was not built. */
export function builtApp(name) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const file = resolve(root, 'dist/jalons.html');
  if (!existsSync(file)) {
    console.error(`${name}: dist/jalons.html is missing. Run "npm run build" first.`);
    process.exit(1);
  }
  const require = createRequire(import.meta.url);
  return { root, file, url: pathToFileURL(file).href, require, chromium: require('playwright').chromium };
}

/**
 * The stage of a script. `t.page` is the page in front, `t.step` the step being played (said when the
 * script fails), `t.problems` what went wrong without stopping it: an error of the page, an error in its
 * console, a request that leaves the single file. `expectedErrors`: the words of the errors a script
 * raises on purpose. `shots`: the folder of the screenshots of `station`, when they are wanted.
 */
export async function openStage(name, options = {}) {
  const app = builtApp(name);
  const browser = await app.chromium.launch(options.launch ?? {});
  const expected = options.expectedErrors ?? [];
  const known = (text) => expected.some((part) => text.includes(part));
  const shotsDir = options.shots ? resolve(options.shots) : '';
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const t = { ...app, name, browser, problems: [], step: 'start', page: undefined, pack: '', shotCount: 0 };

  /** One browser profile per call: a workspace of its own. The page becomes the one in front. */
  t.open = async (locale, { goto = true, viewport = { width: 1440, height: 900 } } = {}) => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => { if (!known(error.message)) t.problems.push(`page error: ${error.message}`); });
    page.on('console', (message) => { if (message.type() === 'error' && !known(message.text())) t.problems.push(`console error: ${message.text()}`); });
    page.on('request', (request) => {
      const target = request.url();
      if (target !== app.url && !target.startsWith('data:') && !target.startsWith('blob:')) t.problems.push(`unexpected request: ${target}`);
    });
    t.page = page;
    if (goto) await page.goto(app.url);
    return context;
  };

  t.count = (selector, wanted) => t.page.waitForFunction(({ at, n }) => document.querySelectorAll(at).length === n, { at: selector, n: wanted });
  Object.assign(t, gestures(t), menus(t), firstElement(t));

  /** With shots: the station in light and dark at full width, then in light at the width of a phone. */
  t.station = async (name) => {
    if (!shotsDir) return;
    t.shotCount += 1;
    const base = join(shotsDir, `${t.pack}-${String(t.shotCount).padStart(2, '0')}-${name}`);
    const theme = await t.page.evaluate(() => document.documentElement.dataset.theme ?? '');
    await t.page.screenshot({ path: `${base}-light.png` });
    await t.page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await t.page.screenshot({ path: `${base}-dark.png` });
    await t.page.evaluate((was) => { if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme; }, theme);
    await t.page.setViewportSize({ width: 420, height: 800 });
    await t.page.waitForTimeout(150);
    await t.page.screenshot({ path: `${base}-narrow.png` });
    await t.page.setViewportSize({ width: 1440, height: 900 });
    await t.page.waitForTimeout(150);
  };

  /** The end of a script that failed: the step, the reason, the problems seen, a screenshot when SMOKE_SHOT asks for one. */
  t.failed = async (error) => {
    console.error(`${name}: FAILED at "${t.step}"\n${error instanceof Error ? error.message : String(error)}`);
    if (process.env.SMOKE_SHOT && t.page) await t.page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
    if (t.problems.length > 0) console.error(t.problems.join('\n'));
    process.exitCode = 1;
  };
  return t;
}

/**
 * The gestures on the cells of a grid (the shared table of the application), for a script that holds its own page:
 * `page` gives the page in front.
 */
export function gridCells(page) {
  /** A cell of a grid (the shared table of the application): by the id of its row and of its column. */
  const cellAt = (grid, rowId, column) => `${testId(grid)} tr[data-row-id="${rowId}"] td[data-column="${column}"]`;
  /** Types in a cell as in a spreadsheet: the cell is selected, the text replaces what it held, Enter keeps it ("" empties it). */
  const typeCell = async (grid, rowId, column, text) => {
    await page().click(cellAt(grid, rowId, column));
    if (text === '') { await page().keyboard.press('Delete'); return; }
    await page().keyboard.type(text);
    await page().keyboard.press('Enter');
  };
  /** Picks a choice of a list cell by its value ("" for none): F2 opens the list, the choice is clicked. */
  const pickCell = async (grid, rowId, column, value) => {
    await page().click(cellAt(grid, rowId, column));
    await page().keyboard.press('F2');
    await page().click(`[role="listbox"] [role="option"][data-value="${value}"]`);
  };
  /** The choices a list cell offers: [value, label] each; the list is closed again. */
  const cellChoices = async (grid, rowId, column) => {
    await page().click(cellAt(grid, rowId, column));
    await page().keyboard.press('F2');
    await page().waitForSelector('[role="listbox"] [role="option"]');
    const choices = await page().$$eval('[role="listbox"] [role="option"]', (options) => options.map((option) => [option.getAttribute('data-value'), option.textContent]));
    await page().keyboard.press('Escape');
    return choices;
  };
  return { cellAt, typeCell, pickCell, cellChoices };
}

/** The gestures of a user on the page in front of the stage. */
function gestures(t) {
  const textOf = async (selector) => (await t.page.innerText(selector)).replace(/\s+/g, ' ').trim();
  const expectText = async (selector, text) => {
    await t.page.waitForFunction(([at, wanted]) => [...document.querySelectorAll(at)].some((node) => (node.textContent ?? '').replace(/\s+/g, ' ').includes(wanted)), [selector, text]).catch(async () => {
      throw new Error(`expected "${text}" in ${selector}, found "${(await textOf(selector).catch(() => '(nothing)')).slice(0, 600)}"`);
    });
  };
  const expectNoText = async (selector, text) => {
    await t.page.waitForFunction(([at, unwanted]) => ![...document.querySelectorAll(at)].some((node) => (node.textContent ?? '').includes(unwanted)), [selector, text]).catch(() => {
      throw new Error(`"${text}" still shows in ${selector}`);
    });
  };
  const gone = (selector) => t.page.waitForSelector(selector, { state: 'detached' });
  const go = (hash) => t.page.evaluate((to) => { location.hash = to; }, hash);
  const saved = () => t.page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  const command = async (typed, id) => {
    await t.page.keyboard.press('Control+K');
    await t.page.waitForSelector(testId('palette'));
    await t.page.keyboard.type(typed);
    await t.page.click(`[data-palette-id="command:${id}"]`);
  };
  const choose = async (field, label) => {
    await t.page.click(`#${field}`);
    await t.page.click(`[role="option"]:has-text("${label}")`);
  };
  const pick = async (trigger, picked) => {
    const [chooser] = await Promise.all([t.page.waitForEvent('filechooser'), trigger()]);
    await chooser.setFiles(picked);
  };
  /** Answers the dialog in front (a message, a report or a question) once it says what is expected. */
  const answer = async (wanted, reply = 'ok') => {
    const front = `${testId('dialog-message')}, ${testId('dialog-report')}, ${testId('dialog-question')}`;
    await t.page.waitForSelector(front);
    if (wanted) {
      await t.page.waitForFunction(([at, text]) => [...document.querySelectorAll(at)].some((node) => `${node.textContent ?? ''} ${[...node.querySelectorAll('textarea')].map((box) => box.value).join(' ')}`.replace(/\s+/g, ' ').includes(text)), [front, wanted]).catch(async () => {
        throw new Error(`the dialog does not say "${wanted}": ${(await textOf(front)).slice(0, 500)}`);
      });
    }
    await t.page.click(`:is(${front}) [data-answer="${reply}"]`);
    await t.page.waitForFunction((at) => document.querySelector(at) === null, `:is(${front}) [data-answer="${reply}"]:not([data-gone])`).catch(() => undefined);
  };
  /** The notes leave: the next gesture is not read against the words of the last one. */
  const dismissNotes = () => t.page.waitForFunction((at) => document.querySelector(at) === null, testId('toast'), { timeout: 20_000 });
  const openRow = async (within, text) => {
    const row = t.page.locator(`${within} tbody tr[data-row-id]`).filter({ hasText: text }).first();
    await row.hover();
    await row.locator(testId('row-open')).click();
  };
  const selectRow = async (within, text) => {
    await t.page.locator(`${within} tbody tr[data-row-id]`).filter({ hasText: text }).first().locator('input[type="checkbox"]').check();
  };
  const { cellAt, typeCell, pickCell, cellChoices } = gridCells(() => t.page);
  /** With SMOKE_SHOTS: the station in light and dark at full width, then in light at the width of a phone. */
  const next = async (title) => { await t.page.click(testId('guide-next')); await expectText(testId('guide-title'), title); };
  return { textOf, expectText, expectNoText, gone, go, saved, command, choose, pick, answer, dismissNotes, openRow, selectRow, cellAt, typeCell, pickCell, cellChoices, next };
}

/** "All commands" and the palette. */
function menus(t) {
  const gone = (selector) => t.page.waitForSelector(selector, { state: 'detached' });
  /** Opens "All commands" on a tab and runs one of its controls. */
  const openMenu = async (tab) => {
    await t.page.click(testId('open-menu'));
    await t.page.waitForSelector(testId('surface-menu'));
    if (tab) await t.page.click(`${testId('surface-menu')} [role="tab"]:text-is("${tab}")`);
  };
  const runControl = async (tab, id) => {
    await openMenu(tab);
    await t.page.click(testId(`control-${id}`));
    await gone(testId('surface-menu'));
  };
  /** The state of every control of the tabs shown: its id, whether it runs, the reason when it does not. */
  const controlsOfAllTabs = async () => {
    const tabs = await t.page.locator(`${testId('surface-menu')} [role="tab"]`).allInnerTexts();
    const found = [];
    for (const tab of tabs) {
      await t.page.click(`${testId('surface-menu')} [role="tab"]:text-is("${tab.trim()}")`);
      found.push(...await t.page.evaluate((name) => Array.from(document.querySelectorAll('[data-testid^="control-"]')).map((button) => ({
        tab: name, id: button.dataset.testid.slice('control-'.length), on: !(button.disabled || button.getAttribute('aria-disabled') === 'true'), reason: button.title ?? '',
      })), tab.trim()));
    }
    return { tabs: tabs.map((tab) => tab.trim()), controls: found };
  };
  /** Runs a command from the palette, by the words of its label. */
  const runFromPalette = async (words) => {
    await t.page.keyboard.press('Control+K');
    await t.page.waitForSelector(testId('palette'));
    await t.page.fill(testId('palette-input'), `>${words}`).catch(() => undefined);
    await t.page.fill(testId('palette-input'), words);
    const item = t.page.locator(`${testId('palette')} .palette__item`).filter({ hasText: words }).first();
    await item.waitFor();
    await item.click();
    await gone(testId('palette'));
  };
  return { openMenu, runControl, controlsOfAllTabs, runFromPalette };
}

/** The same readings on the FIRST element of a selector only, and the answers given inside one dialog. */
function firstElement(t) {
  /** The text of an element, the long texts the notifier locks in a text area included. */
  const firstText = (selector) => t.page.evaluate((at) => {
    const element = document.querySelector(at);
    if (!element) throw new Error(`${at} is absent`);
    return [element.textContent ?? '', ...Array.from(element.querySelectorAll('textarea')).map((area) => area.value)].join(' ').replace(/\s+/g, ' ').trim();
  }, selector);
  const expectFirstText = async (selector, wanted) => {
    await t.page.waitForFunction(({ at, text }) => {
      const element = document.querySelector(at);
      if (!element) return false;
      return [element.textContent ?? '', ...Array.from(element.querySelectorAll('textarea')).map((area) => area.value)].join(' ').replace(/\s+/g, ' ').includes(text);
    }, { at: selector, text: wanted })
      .catch(async () => { throw new Error(`"${wanted}" not found in ${selector}: ${await firstText(selector).catch(() => '(absent)')}`); });
  };
  /** Answers the dialog of the notifier in front. */
  const answerIn = async (selector, which) => {
    await t.page.click(`${selector} [data-answer="${which}"]`);
  };
  const closeNotes = async () => {
    await t.page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button[aria-label]').forEach((button) => button.click()));
  };
  return { firstText, expectFirstText, answerIn, closeNotes };
}

/**
 * The matrix of the Tracker shows a column for each activity type met (R-SMX-09). A script that types the first
 * activity of a project straight in its cell turns on the columns of every active type first, by the option of the
 * configuration.
 */
export async function showEveryType(page) {
  await page.evaluate(() => { location.hash = '#/configuration/options/matrix'; });
  await page.fill(`${testId('config-options')} input[type="search"]`, 'typeColumns');
  const row = `${testId('option-row')}[data-option="matrix.typeColumns"]`;
  await page.click(`${row} td[data-column="current"]`);
  await page.keyboard.type('all');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${row}[data-changed="true"]`);
}
