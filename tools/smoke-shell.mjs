// End-to-end smoke test of the shell, its commands and the maintenance
// (inventory 10), on the built single file. On a Tracker workspace: the "All
// commands" panel draws the whole ribbon and no control is missing; the
// demonstration is loaded; a verification reports and repairs; a question
// asked over a dialog can be answered and Escape closes a dialog whatever has
// the focus; the data is reset behind a restore point and the reset is
// undone; the activity log is filtered and exported; the developer tools open
// behind their setting and the error screen recovers. On a generic workspace:
// the surface of the pack, the first day of the week in the calendar and the
// Gantt, the notes that never cover the bottom of a view, the dashboard
// reordered by drag and drop, the warning of the budget before a deletion,
// printing, "About", the keyboard sheet, a copy saved and the notice of a
// newer version read from the workspace.
// Run after a build: npm run build && node tools/smoke-shell.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:shell: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');
const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;

const testId = (id) => `[data-testid="${id}"]`;
const QUESTION = testId('dialog-question');
const MESSAGE = testId('dialog-message');
const REPORT = testId('dialog-report');

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;

/** One browser profile per pack: a workspace of its own. */
async function openPage(locale) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale, acceptDownloads: true });
  const opened = await context.newPage();
  opened.setDefaultTimeout(10_000);
  // The error screen is tested on purpose: its own error is expected, any other is a failure.
  opened.on('pageerror', (error) => { if (!error.message.includes('Test failure raised')) problems.push(`page error: ${error.message}`); });
  opened.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Test failure raised')) problems.push(`console error: ${message.text()}`);
  });
  opened.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  return opened;
}

const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
const gone = (selector) => page.waitForSelector(selector, { state: 'detached' });
const count = (selector, wanted) => page.waitForFunction(({ at, n }) => document.querySelectorAll(at).length === n, { at: selector, n: wanted });
/** The text of an element, the long texts the notifier locks in a text area included. */
const textOf = (selector) => page.evaluate((at) => {
  const element = document.querySelector(at);
  if (!element) throw new Error(`${at} is absent`);
  return [element.textContent ?? '', ...Array.from(element.querySelectorAll('textarea')).map((area) => area.value)].join(' ').replace(/\s+/g, ' ').trim();
}, selector);
const expectText = async (selector, wanted) => {
  await page.waitForFunction(({ at, text }) => {
    const element = document.querySelector(at);
    if (!element) return false;
    return [element.textContent ?? '', ...Array.from(element.querySelectorAll('textarea')).map((area) => area.value)].join(' ').replace(/\s+/g, ' ').includes(text);
  }, { at: selector, text: wanted })
    .catch(async () => { throw new Error(`"${wanted}" not found in ${selector}: ${await textOf(selector).catch(() => '(absent)')}`); });
};
/** Answers the dialog of the notifier in front. */
const answer = async (selector, which) => {
  await page.click(`${selector} [data-answer="${which}"]`);
};
const dismissNotes = async () => {
  await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button[aria-label]').forEach((button) => button.click()));
};
/** Opens "All commands" on a tab and runs one of its controls. */
const openMenu = async (tab) => {
  await page.click(testId('open-menu'));
  await page.waitForSelector(testId('surface-menu'));
  if (tab) await page.click(`${testId('surface-menu')} [role="tab"]:text-is("${tab}")`);
};
const runControl = async (tab, id) => {
  await openMenu(tab);
  await page.click(testId(`control-${id}`));
  await gone(testId('surface-menu'));
};
/** The state of every control of the tabs shown: its id, whether it runs, the reason when it does not. */
const controlsOfAllTabs = async () => {
  const tabs = await page.locator(`${testId('surface-menu')} [role="tab"]`).allInnerTexts();
  const found = [];
  for (const tab of tabs) {
    await page.click(`${testId('surface-menu')} [role="tab"]:text-is("${tab.trim()}")`);
    found.push(...await page.evaluate((name) => Array.from(document.querySelectorAll('[data-testid^="control-"]')).map((button) => ({
      tab: name, id: button.dataset.testid.slice('control-'.length), on: !(button.disabled || button.getAttribute('aria-disabled') === 'true'), reason: button.title ?? '',
    })), tab.trim()));
  }
  return { tabs: tabs.map((tab) => tab.trim()), controls: found };
};
/** Runs a command from the palette, by the words of its label. */
const runFromPalette = async (words) => {
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.fill(testId('palette-input'), `>${words}`).catch(() => undefined);
  await page.fill(testId('palette-input'), words);
  const item = page.locator(`${testId('palette')} .palette__item`).filter({ hasText: words }).first();
  await item.waitFor();
  await item.click();
  await gone(testId('palette'));
};

try {
  // ------------------------------------------------------------------ Tracker
  page = await openPage('en-US');
  step = 'tracker: first run';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await saved();

  step = 'tracker: "All commands" draws the ribbon, tab by tab, and no control is missing';
  await openMenu();
  const ribbon = await controlsOfAllTabs();
  for (const tab of ['Home', 'Import', 'Setup', 'Tracker']) if (!ribbon.tabs.includes(tab)) throw new Error(`tab ${tab} is missing: ${ribbon.tabs.join(', ')}`);
  if (ribbon.tabs.includes('Gantt')) throw new Error('a contextual tab shows away from its view');
  if (ribbon.controls.length < 55) throw new Error(`only ${ribbon.controls.length} controls in the permanent tabs`);
  const missing = ribbon.controls.filter((control) => control.reason.includes('not available'));
  if (missing.length > 0) throw new Error(`controls without a command: ${missing.map((control) => control.id).join(', ')}`);
  const freeze = ribbon.controls.find((control) => control.id === 'Set_FreezePanes');
  if (!freeze || freeze.on || !freeze.reason.includes('Excel only')) throw new Error('a control Excel alone had does not say what replaces it');
  const inspector = ribbon.controls.find((control) => control.id === 'Set_ShowDataSheets');
  if (!inspector || inspector.on) throw new Error('the data sheets are offered without the developer mode');
  // The search finds a control whatever its tab.
  await page.fill(testId('surface-search'), 'verify');
  await page.waitForSelector(testId('control-Set_Verify'));
  await page.click(testId('surface-close'));
  await gone(testId('surface-menu'));

  step = 'tracker: every control is in the palette and takes a shortcut';
  await page.keyboard.press('Control+K');
  await page.fill(testId('palette-input'), 'Navigate › Agenda');
  await page.waitForSelector(`${testId('palette')} .palette__item:has-text("Home › Navigate › Agenda")`);
  await page.keyboard.press('Escape');
  await gone(testId('palette'));
  await page.evaluate(() => { location.hash = '#/preferences/shortcuts'; });
  await expectText('main', 'Home › Navigate › Agenda');
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.waitForSelector(testId('projects-page'));

  step = 'tracker: the demonstration of the pack is loaded from the Setup tab';
  await runControl('Setup', 'Set_DemoWorkbook');
  await expectText(MESSAGE, 'Demonstration loaded');
  await answer(MESSAGE, 'ok');
  await count(`${testId('projects-page')} [data-row-id], ${testId('projects-page')} ${testId('project-card')}`, 2).catch(async () => {
    const body = await textOf(testId('projects-page'));
    if (!body.includes('DEMO')) throw new Error(`the projects of the demonstration are not listed: ${body.slice(0, 300)}`);
  });
  await saved();

  step = 'tracker: with a project in front, the views open from the Home tab and the contextual tab shows';
  await runControl('Home', 'Gnt_Show');
  await page.waitForSelector(testId('project-page'));
  await page.waitForFunction(() => location.hash.endsWith('/gantt'));
  await openMenu();
  const inGantt = await controlsOfAllTabs();
  if (!inGantt.tabs.includes('Gantt')) throw new Error(`the Gantt tab does not show in front of the Gantt: ${inGantt.tabs.join(', ')}`);
  const refresh = await textOf(testId('control-App_RefreshView')).catch(() => '');
  await page.click(`${testId('surface-menu')} [role="tab"]:text-is("Home")`);
  await expectText(testId('control-App_RefreshView'), 'Refresh Gantt');
  await page.click(testId('control-App_RefreshView'));
  await gone(testId('surface-menu'));
  await expectText('.toasts', 'refreshed');
  await dismissNotes();
  void refresh;

  step = 'tracker: Verify Installation reports a healthy workspace in the words of the Tracker';
  await runControl('Setup', 'Set_Verify');
  await page.waitForSelector(testId('verify-dialog'));
  await expectText(testId('verify-report'), 'Verification complete. All the expected sheets, tables and columns are in place');
  if ((await page.getAttribute(testId('verify-report'), 'data-problems')) !== '0') throw new Error('a new workspace has problems');

  step = 'defect (a): a question asked while a dialog is showing is drawn over it and can be answered';
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.fill(testId('palette-input'), 'Reset Workbook Data');
  await page.locator(`${testId('palette')} .palette__item`).filter({ hasText: 'Reset Workbook Data' }).first().click();
  await page.waitForSelector(QUESTION);
  const layers = await page.evaluate(() => {
    const depth = (selector) => Number(getComputedStyle(document.querySelector(selector).closest('.scrim')).zIndex);
    return { question: depth('[data-testid="dialog-question"]'), dialog: depth('[data-testid="verify-dialog"]') };
  });
  if (!(layers.question > layers.dialog)) throw new Error(`the question (z ${layers.question}) is not over the dialog (z ${layers.dialog})`);
  await expectText(QUESTION, 'erases the data');
  // A real click: it fails when the scrim of the dialog behind covers the button.
  await page.click(`${QUESTION} [data-answer="no"]`, { timeout: 3000 });
  await gone(QUESTION);
  await page.waitForSelector(testId('verify-dialog'));

  step = 'defect (b): Escape closes the dialog even when the focus is outside it';
  await page.evaluate(() => { document.activeElement?.blur(); document.body.focus(); });
  await page.keyboard.press('Escape');
  await gone(testId('verify-dialog'));

  step = 'tracker: Reset Workbook Data warns, asks about the reference lists, takes a restore point and is undone';
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.waitForSelector(testId('projects-page'));
  await runControl('Setup', 'Set_ResetData');
  await expectText(QUESTION, 'A restore point is taken first');
  await answer(QUESTION, 'yes');
  await expectText(QUESTION, 'What should happen to the reference lists');
  await expectText(`${QUESTION} [data-answer="yes"]`, 'Keep');
  await expectText(`${QUESTION} [data-answer="no"]`, 'Restore');
  await answer(QUESTION, 'yes');
  await expectText(REPORT, 'Work data erased');
  await expectText(REPORT, 'Reference lists kept as they are.');
  await answer(REPORT, 'ok');
  await page.waitForFunction(() => !document.querySelector('[data-testid="projects-page"]')?.textContent?.includes('DEMO'));
  await saved();
  // The restore point "before the data was reset" is listed in the history panel.
  await page.click(testId('open-history'));
  await page.waitForSelector(testId('history-panel'));
  const pointsTab = page.locator(`${testId('history-panel')} [role="tab"]`).filter({ hasText: 'Restore points' });
  if (await pointsTab.count()) await pointsTab.first().click();
  await page.waitForSelector(`${testId('restore-point')}[data-reason="reset"]`);
  await expectText(`${testId('restore-point')}[data-reason="reset"]`, 'Before the data was reset');
  await page.keyboard.press('Escape');
  await gone(testId('history-panel'));
  // One gesture: Undo brings the whole workspace back.
  await page.click(testId('undo'));
  await expectText(testId('projects-page'), 'DEMO');
  await dismissNotes();
  await saved();

  step = 'tracker: the demonstration is removed in one gesture, with what was written under it';
  await runFromPalette('Remove the demonstration');
  await expectText(QUESTION, 'Remove the demonstration data');
  await answer(QUESTION, 'yes');
  await page.waitForFunction(() => !document.querySelector('[data-testid="projects-page"]')?.textContent?.includes('DEMO'));
  await dismissNotes();

  step = 'tracker: the activity log lists the operations, is filtered by level and by text, and is exported';
  await runControl('Setup', 'App_OpenLog');
  await page.waitForSelector(testId('log-dialog'));
  await expectText(testId('log-tail'), 'Last ');
  await expectText(testId('log-tail'), 'jalons-log.txt');
  await expectText(testId('log-tail'), 'workspace opened (tracker');
  await expectText(testId('log-tail'), 'Reset');
  await expectText(testId('log-tail'), 'Log opened by the user');
  await expectText(testId('log-retention'), '500');
  await page.fill(testId('log-filter'), 'demo');
  await page.waitForSelector(`${testId('log-lines')} li[data-level]`);
  const shown = Number(await page.getAttribute(testId('log-count'), 'data-shown'));
  const total = Number(await page.getAttribute(testId('log-count'), 'data-total'));
  if (!(shown >= 2 && shown < total)) throw new Error(`the filter shows ${shown} of ${total} lines`);
  await page.selectOption(testId('log-level'), 'ERROR');
  await page.waitForFunction(() => document.querySelector('[data-testid="log-count"]')?.getAttribute('data-shown') === '0');
  await page.selectOption(testId('log-level'), '');
  const [logFile] = await Promise.all([page.waitForEvent('download'), page.click(testId('log-export'))]);
  if (logFile.suggestedFilename() !== 'jalons-log.txt') throw new Error(`the log is exported as ${logFile.suggestedFilename()}`);
  const exportedLog = readFileSync(await logFile.path(), 'utf8');
  if (!/demo/i.test(exportedLog) || exportedLog.split('\n').length !== shown) throw new Error('the export does not hold the filtered lines');
  await page.click(testId('log-close'));
  await gone(testId('log-dialog'));
  await dismissNotes();

  step = 'tracker: Development Mode is a setting; on, the data sheets and the timings show';
  await runControl('Setup', 'Set_DeveloperMode');
  await page.waitForSelector(testId('developer-dialog'));
  await expectText('.toasts', 'Developer mode ON');
  await page.selectOption(testId('developer-entity'), 'stage');
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="developer-rows"]')?.getAttribute('data-total')) > 3);
  await expectText(testId('developer-tables'), 'createdOn');
  await page.click(`${testId('developer-dialog')} [role="tab"]:has-text("Timings")`);
  await expectText(testId('developer-timings'), 'verify');
  await page.click(`${testId('developer-dialog')} [role="tab"]:has-text("Diagnostics")`);
  await expectText(testId('developer-diagnostics'), 'Tracker 2.4.2');
  await expectText(testId('developer-diagnostics'), 'Commands registered');

  step = 'tracker: a screen that fails shows a readable report and recovers';
  await page.click(testId('developer-crash'));
  await page.waitForSelector(testId('error-boundary'));
  await expectText(testId('error-boundary'), 'Something went wrong');
  await expectText(testId('error-report'), 'Something went wrong in developer tools.');
  await expectText(testId('error-report'), 'Tracker 2.4.2');
  await expectText(testId('error-report'), 'tracker v');
  await page.click(testId('error-retry'));
  await gone(testId('error-boundary'));
  await page.waitForSelector(testId('projects-page'));
  // The window that was open is drawn again as it was.
  await page.click(testId('developer-close'));
  await gone(testId('developer-dialog'));
  await dismissNotes();
  // The data sheets are offered now; the mode is turned off again from the same control.
  await openMenu('Setup');
  if (await page.locator(testId('control-Set_ShowDataSheets')).isDisabled()) throw new Error('the data sheets are not offered in developer mode');
  await page.click(testId('control-Set_DeveloperMode'));
  await gone(testId('surface-menu'));
  await expectText('.toasts', 'Developer mode OFF');
  await dismissNotes();

  step = 'tracker: About names the Tracker, its version, the pack and what the storage holds';
  await runControl('Setup', 'App_About');
  await page.waitForSelector(testId('about-dialog'));
  await expectText(testId('about-name'), 'Tracker');
  await expectText(testId('about-version'), '2.4.2');
  await expectText(testId('about-pack'), 'tracker v');
  await expectText(testId('about-schema'), 'workspace 1, application 1');
  if (!/\d (B|KB|MB)/.test(await textOf(testId('about-storage')))) throw new Error(`storage usage: ${await textOf(testId('about-storage'))}`);
  await page.click(testId('about-close'));
  await gone(testId('about-dialog'));
  await saved();

  step = 'tracker: a dialog larger than the window is brought back into it and scrolls (F-APP-33)';
  await page.setViewportSize({ width: 700, height: 380 });
  await page.keyboard.press('Control+/');
  await page.waitForSelector(testId('keys-dialog'));
  const fit = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="keys-dialog"]').getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: window.innerHeight, width: window.innerWidth };
  });
  if (fit.top < 0 || fit.left < 0 || fit.bottom > fit.height + 0.5 || fit.right > fit.width + 0.5) throw new Error(`the dialog leaves the window: ${JSON.stringify(fit)}`);
  await page.click(testId('keys-close'));
  await gone(testId('keys-dialog'));
  await page.setViewportSize({ width: 1440, height: 900 });

  step = 'tracker: one writer at a time - a second window of the same workspace reads only, the first keeps writing (R-APP-07, R-APP-08)';
  const second = await page.context().newPage();
  second.setDefaultTimeout(10_000);
  await second.goto(url);
  await second.waitForSelector(testId('projects-page'));
  await second.waitForSelector(testId('read-only-banner'));
  const banner = (await second.locator(testId('read-only-banner')).innerText()).replace(/\s+/g, ' ');
  if (!banner.includes('This tracker is open read-only (locked by someone else')) throw new Error(`the second window says: ${banner}`);
  // After the time a reloaded page is given, it is still read-only: the first window is alive.
  await second.waitForTimeout(1800);
  if (!(await second.locator(testId('read-only-banner')).count())) throw new Error('the second window took the writing while the first is open');
  await second.close();
  if (await page.locator(testId('read-only-banner')).count()) throw new Error('the first window lost the writing');
  // The page reloaded is the writer again: the page it replaces lets go.
  await page.reload();
  await page.waitForSelector(testId('projects-page'));
  await page.waitForTimeout(1800);
  if (await page.locator(testId('read-only-banner')).count()) throw new Error('a reloaded page stays read-only');
  await page.context().close();

  // ------------------------------------------------------------------ generic
  page = await openPage('fr-FR');
  step = 'generic: first run, the demonstration from the surface of the pack';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await openMenu();
  const menu = await controlsOfAllTabs();
  if (menu.tabs.join('|') !== 'Aller à|Espace de travail') throw new Error(`tabs of the generic surface: ${menu.tabs.join('|')}`);
  const absent = menu.controls.filter((control) => control.reason.includes('pas disponible'));
  if (absent.length > 0) throw new Error(`controls without a command: ${absent.map((control) => control.id).join(', ')}`);
  await page.click(`${testId('surface-menu')} [role="tab"]:text-is("Espace de travail")`);
  await page.click(testId('control-fileDemo'));
  await gone(testId('surface-menu'));
  await expectText('.toasts', 'Démonstration chargée');
  await dismissNotes();
  await saved();

  step = 'defect (f): the first day of the week of the user is the one of the calendar and of the Gantt';
  await page.evaluate(() => { location.hash = '#/preferences'; });
  const weekStart = testId('setting-format.weekStart');
  await page.waitForSelector(weekStart);
  await page.click(`${weekStart} .select__button`);
  await page.click('[role="option"][data-value="sunday"]');
  await saved();
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.waitForSelector(testId('projects-page'));
  await runControl('Aller à', 'goTasks');
  await page.waitForSelector(testId('view-tasks'));
  const taskRows = `${testId('view-tasks')} tbody tr[data-row-id]`;
  await page.waitForSelector(taskRows);
  await page.locator(taskRows).first().hover();
  await page.locator(taskRows).first().locator(testId('row-open')).click();
  await page.waitForSelector(testId('drawer'));
  await page.locator(`${testId('drawer')} button.input-wrap__affix[aria-haspopup="dialog"]`).first().click();
  await page.waitForSelector('.calendar__grid');
  const firstDay = await page.evaluate(() => new Date(`${document.querySelector('.calendar__grid [data-date]').dataset.date}T00:00:00Z`).getUTCDay());
  if (firstDay !== 0) throw new Error(`the weeks of the calendar start on day ${firstDay}, not on Sunday`);
  await page.keyboard.press('Escape');
  await page.click(testId('drawer-close')).catch(() => undefined);
  await gone(testId('drawer'));

  step = 'defect (c): a note never covers the bottom of the Gantt';
  await runControl('Aller à', 'goGantt');
  await page.waitForSelector(testId('gantt-timeline'));
  await runFromPalette('Rafraîchir toutes les vues');
  await page.waitForSelector(testId('toast'));
  const overlap = await page.evaluate(() => {
    const toast = document.querySelector('.toasts').getBoundingClientRect();
    const main = document.querySelector('.shell__content').getBoundingClientRect();
    return { toastTop: toast.top, contentBottom: main.bottom, room: getComputedStyle(document.documentElement).getPropertyValue('--note-room') };
  });
  if (overlap.contentBottom > overlap.toastTop + 0.5) throw new Error(`the note (top ${overlap.toastTop}) covers the view (bottom ${overlap.contentBottom}, room ${overlap.room})`);
  await dismissNotes();
  await page.waitForFunction(() => (getComputedStyle(document.documentElement).getPropertyValue('--note-room') || '0px').trim() === '0px');

  step = 'defect (d): deleting a task that carries a budget says so before deleting';
  await runControl('Aller à', 'goTasks');
  await page.waitForSelector(taskRows);
  await page.locator(taskRows).first().hover();
  await page.locator(taskRows).first().locator(testId('row-open')).click();
  await page.waitForSelector(testId('drawer'));
  await page.fill('#form-workItem-cost', '1500');
  await page.click(`${testId('drawer')} ${testId('form-submit')}`);
  await saved();
  await page.click(testId('drawer-close')).catch(() => undefined);
  await gone(testId('drawer'));
  await dismissNotes();
  await page.locator(taskRows).first().hover();
  await page.locator(taskRows).first().locator('button[aria-label="Supprimer"]').click();
  await expectText(QUESTION, 'retire aussi son budget des totaux');
  await answer(QUESTION, 'no');
  await gone(QUESTION);

  step = 'defect (g): the widgets of the dashboard are reordered by drag and drop, the buttons staying';
  await page.click(testId('rail-dashboard'));
  await page.waitForSelector(testId('dashboard-home'));
  await page.click(testId('dashboard-arrange'));
  const widgetIds = () => page.evaluate(() => Array.from(document.querySelectorAll('[data-testid="widget"]')).map((widget) => widget.dataset.id));
  let before = await widgetIds();
  while (before.length < 2) {
    await page.click(testId('dashboard-add'));
    await page.click('[role="menuitem"] >> nth=0');
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="widget"]').length > n, before.length);
    before = await widgetIds();
  }
  const first = `${testId('widget')}[data-id="${before[0]}"]`;
  const last = `${testId('widget')}[data-id="${before[before.length - 1]}"]`;
  const target = await page.locator(last).boundingBox();
  await page.dragAndDrop(`${first} .widget__head`, last, { targetPosition: { x: target.width - 8, y: 12 } });
  await page.waitForFunction(({ id, n }) => {
    const ids = Array.from(document.querySelectorAll('[data-testid="widget"]')).map((widget) => widget.dataset.id);
    return ids.length === n && ids[n - 1] === id;
  }, { id: before[0], n: before.length });
  if (!(await page.locator(`${first} button`).count())) throw new Error('the buttons of the widget are gone');
  await saved();
  await page.reload();
  await page.waitForSelector(testId('dashboard-home'));
  const after = await widgetIds();
  if (after[after.length - 1] !== before[0]) throw new Error(`the order is not kept: ${after.join(', ')}`);

  step = 'generic: printing shows the view alone; the command opens the printing of the browser';
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await runFromPalette('Imprimer');
  if (!(await page.evaluate(() => window.__printed === true))) throw new Error('the print command does not print');
  await page.emulateMedia({ media: 'print' });
  const chrome = await page.evaluate(() => ['.rail', '.topbar'].map((selector) => getComputedStyle(document.querySelector(selector)).display));
  if (chrome.some((display) => display !== 'none')) throw new Error(`the chrome is printed: ${chrome.join(', ')}`);
  await page.emulateMedia({ media: 'screen' });

  step = 'generic: the keyboard sheet lists the shortcuts of the commands, as the user set them';
  await page.keyboard.press('Control+/');
  await page.waitForSelector(testId('keys-sheet'));
  if (Number(await page.getAttribute(testId('keys-sheet'), 'data-count')) < 8) throw new Error('the keyboard sheet lists too few shortcuts');
  await page.waitForSelector(`${testId('keys-sheet')} [data-command="shell.palette"][data-keys="Ctrl+K"]`);
  await page.waitForSelector(`${testId('keys-sheet')} [data-command="shell.menu"][data-keys="Alt+M"]`);
  await page.click(testId('keys-close'));
  await gone(testId('keys-dialog'));

  step = 'generic: About gives the version of the build and the storage used';
  await runControl('Espace de travail', 'helpAbout');
  await expectText(testId('about-version'), version);
  await expectText(testId('about-pack'), 'generic v');
  if (!/\d{4}/.test(await textOf(testId('about-builtOn')))) throw new Error(`build date: ${await textOf(testId('about-builtOn'))}`);
  if (!/\d (o|B|KB|MB)/.test(await textOf(testId('about-storage')))) throw new Error(`storage usage: ${await textOf(testId('about-storage'))}`);
  await page.click(testId('about-close'));
  await gone(testId('about-dialog'));

  step = 'generic: a copy is saved as a file named as a copy, from the menu and with Ctrl+S (F-APP-05)';
  const [byKey] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
  if (!/ - copie \d{4}-\d{2}-\d{2}\.jalons\.json$/.test(byKey.suggestedFilename())) throw new Error(`Ctrl+S saves ${byKey.suggestedFilename()}`);
  await dismissNotes();
  await openMenu('Espace de travail');
  const [copy] = await Promise.all([page.waitForEvent('download'), page.click(testId('control-fileCopy'))]);
  if (!/ - copie \d{4}-\d{2}-\d{2}\.jalons\.json$/.test(copy.suggestedFilename())) throw new Error(`the copy is named ${copy.suggestedFilename()}`);
  const copyPath = await copy.path();
  await dismissNotes();

  step = 'generic: a workspace written by a newer application says so at the opening (single-file notice)';
  const snapshot = JSON.parse(readFileSync(copyPath, 'utf8'));
  if (snapshot.meta?.lastWriter?.version !== version) throw new Error(`the workspace does not remember the application that wrote it: ${JSON.stringify(snapshot.meta?.lastWriter)}`);
  snapshot.meta.lastWriter = { version: '99.1.0', build: '2099-01-01' };
  const newer = resolve(dirname(copyPath), 'newer.jalons.json');
  writeFileSync(newer, JSON.stringify(snapshot));
  await openMenu('Espace de travail');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(testId('control-fileImport'))]);
  await chooser.setFiles(newer);
  await answer(QUESTION, 'yes');
  await expectText(MESSAGE, '99.1.0');
  await expectText(MESSAGE, 'est disponible');
  await answer(MESSAGE, 'ok');
  await saved();
  // The automatic backup of the day was taken at an opening, and is a restore point.
  await page.waitForTimeout(2200);
  await page.click(testId('open-history'));
  await page.waitForSelector(testId('history-panel'));
  const points = page.locator(`${testId('history-panel')} [role="tab"]`).filter({ hasText: 'Points de restauration' });
  if (await points.count()) await points.first().click();
  await page.waitForSelector(`${testId('restore-point')}[data-reason="backup"]`);
  await page.waitForSelector(`${testId('restore-point')}[data-reason="import"]`);

  step = 'no error on the way';
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:shell: OK');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:shell: FAILED at "${step}"\n${error?.stack ?? error}`);
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
