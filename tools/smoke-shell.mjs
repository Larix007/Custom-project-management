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
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openStage, testId } from './smoke-kit.mjs';
import { genericShell } from './smoke-shell-generic.mjs';

// The error screen is tested on purpose: its own error is expected, any other is a failure.
const t = await openStage('smoke:shell', { expectedErrors: ['Test failure raised'] });
const { url, problems, browser, saved, gone, count, openMenu, runControl, controlsOfAllTabs, runFromPalette, firstText: textOf, expectFirstText: expectText, answerIn: answer, closeNotes: dismissNotes } = t;
const version = JSON.parse(readFileSync(resolve(t.root, 'package.json'), 'utf8')).version;
const QUESTION = testId('dialog-question');
const MESSAGE = testId('dialog-message');
const REPORT = testId('dialog-report');

try {
  // ------------------------------------------------------------------ Tracker
  await t.open('en-US', { goto: false });
  const page = t.page;
  t.step = 'tracker: first run';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await saved();

  t.step = 'tracker: "All commands" draws the ribbon, tab by tab, and no control is missing';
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

  t.step = 'tracker: every control is in the palette and takes a shortcut';
  await page.keyboard.press('Control+K');
  await page.fill(testId('palette-input'), 'Navigate › Agenda');
  await page.waitForSelector(`${testId('palette')} .palette__item:has-text("Home › Navigate › Agenda")`);
  await page.keyboard.press('Escape');
  await gone(testId('palette'));
  await page.evaluate(() => { location.hash = '#/preferences/shortcuts'; });
  // The commands are the shared grid: it draws the rows in sight, so the command is searched before it is read.
  await page.fill(`${testId('prefs-shortcuts')} input[type="search"]`, 'Navigate › Agenda');
  await expectText('main', 'Home › Navigate › Agenda');
  await page.evaluate(() => { location.hash = '#/projects'; });
  await page.waitForSelector(testId('projects-page'));

  t.step = 'tracker: the demonstration of the pack is loaded from the Setup tab';
  await runControl('Setup', 'Set_DemoWorkbook');
  await expectText(MESSAGE, 'Demonstration loaded');
  // F-APP-04: the baseline of the project that carries a cost is taken from the forecast, as a draft left to approve.
  await expectText(MESSAGE, 'Baseline drafts taken from the forecast: 1 (Budget > Baseline > Apply Revision approves them).');
  await answer(MESSAGE, 'ok');
  await count(`${testId('projects-page')} [data-row-id], ${testId('projects-page')} ${testId('project-card')}`, 2).catch(async () => {
    const body = await textOf(testId('projects-page'));
    if (!body.includes('DEMO')) throw new Error(`the projects of the demonstration are not listed: ${body.slice(0, 300)}`);
  });
  await saved();

  t.step = 'tracker: with a project in front, the views open from the Home tab and the contextual tab shows';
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

  t.step = 'tracker: Verify Installation reports a healthy workspace in the words of the Tracker';
  await runControl('Setup', 'Set_Verify');
  await page.waitForSelector(testId('verify-dialog'));
  await expectText(testId('verify-report'), 'Verification complete. All the expected sheets, tables and columns are in place');
  if ((await page.getAttribute(testId('verify-report'), 'data-problems')) !== '0') throw new Error('a new workspace has problems');

  t.step = 'defect (a): a question asked while a dialog is showing is drawn over it and can be answered';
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

  t.step = 'defect (b): Escape closes the dialog even when the focus is outside it';
  await page.evaluate(() => { document.activeElement?.blur(); document.body.focus(); });
  await page.keyboard.press('Escape');
  await gone(testId('verify-dialog'));

  t.step = 'tracker: Reset Workbook Data warns, asks about the reference lists, takes a restore point and is undone';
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

  t.step = 'tracker: the demonstration is removed in one gesture, with what was written under it';
  await runFromPalette('Remove the demonstration');
  await expectText(QUESTION, 'Remove the demonstration data');
  await answer(QUESTION, 'yes');
  await page.waitForFunction(() => !document.querySelector('[data-testid="projects-page"]')?.textContent?.includes('DEMO'));
  await dismissNotes();

  t.step = 'tracker: the activity log lists the operations, is filtered by level and by text, and is exported';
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

  t.step = 'tracker: Development Mode is a setting; on, the data sheets and the timings show';
  await runControl('Setup', 'Set_DeveloperMode');
  await page.waitForSelector(testId('developer-dialog'));
  await expectText('.toasts', 'Developer mode ON');
  await page.selectOption(testId('developer-entity'), 'stage');
  await page.waitForFunction(() => Number(document.querySelector('[data-testid="developer-rows"]')?.getAttribute('data-total')) > 3);
  // The stored rows are the shared grid: it draws the columns in sight, End goes to the last ones (the system fields).
  await page.click(`${testId('developer-grid')} tbody tr[data-row-id] td[data-column="id"]`);
  await page.keyboard.press('End');
  await expectText(testId('developer-tables'), 'createdOn');
  await page.click(`${testId('developer-dialog')} [role="tab"]:has-text("Timings")`);
  await expectText(testId('developer-timings'), 'verify');
  await page.click(`${testId('developer-dialog')} [role="tab"]:has-text("Diagnostics")`);
  await expectText(testId('developer-diagnostics'), 'Tracker 2.4.2');
  await expectText(testId('developer-diagnostics'), 'Commands registered');

  t.step = 'tracker: a screen that fails shows a readable report and recovers';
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

  t.step = 'tracker: About names the Tracker, its version, the pack and what the storage holds';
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

  t.step = 'tracker: a dialog larger than the window is brought back into it and scrolls (F-APP-33)';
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

  t.step = 'tracker: NARROW-WIDTH-TOP-BAR at 420 px and 600 px the top bar wraps: the page is no wider than the window and every button of the bar stays in reach';
  for (const width of [420, 600]) {
    await page.setViewportSize({ width, height: 800 });
    const narrow = await page.evaluate(() => ({
      over: document.documentElement.scrollWidth - window.innerWidth,
      out: [...document.querySelectorAll('.topbar button')].filter((item) => item.offsetParent && (item.getBoundingClientRect().right > window.innerWidth + 1 || item.getBoundingClientRect().left < -1)).map((item) => item.dataset.testid ?? item.textContent.trim()),
    }));
    if (narrow.over > 0 || narrow.out.length > 0) throw new Error(`at ${width} px the page overflows by ${narrow.over} px; out of reach: ${narrow.out.join(', ')}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  t.step = 'tracker: one writer at a time - a second window of the same workspace reads only, the first keeps writing (R-APP-07, R-APP-08)';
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

  await genericShell(t, version);

  t.step = 'no error on the way';
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:shell: OK');
} catch (error) {
  await t.failed(error);
} finally {
  await browser.close();
}
