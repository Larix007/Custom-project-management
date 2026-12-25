// The generic leg of the smoke test of the shell (tools/smoke-shell.mjs): the surface of the pack, the first
// day of the week, the notes and the bottom of a view, the warning of the budget before a deletion, the
// dashboard reordered, printing, the keyboard sheet, "About", a copy saved and the notice of a newer version.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { testId } from './smoke-kit.mjs';

const QUESTION = testId('dialog-question');
const MESSAGE = testId('dialog-message');

export async function genericShell(t, version) {
  const { url, problems, saved, gone, count, openMenu, runControl, controlsOfAllTabs, runFromPalette, firstText: textOf, expectFirstText: expectText, answerIn: answer, closeNotes: dismissNotes } = t;
  // ------------------------------------------------------------------ generic
  await t.open('fr-FR', { goto: false });
  const page = t.page;
  t.step = 'generic: first run, the demonstration from the surface of the pack';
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

  t.step = 'defect (f): the first day of the week of the user is the one of the calendar and of the Gantt';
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

  t.step = 'defect (c): a note never covers the bottom of the Gantt';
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
  // The window made narrow: the note wraps on more lines and the room is measured again, without waiting for another note.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 300, height: wide.height });
  await page.waitForFunction((before) => getComputedStyle(document.documentElement).getPropertyValue('--note-room').trim() !== before.trim(), overlap.room)
    .catch(() => { throw new Error(`the room left for the notes (${overlap.room}) is not measured again when the window is resized`); });
  const narrow = await page.evaluate(() => ({ toastTop: document.querySelector('.toasts').getBoundingClientRect().top, contentBottom: document.querySelector('.shell__content').getBoundingClientRect().bottom }));
  if (narrow.contentBottom > narrow.toastTop + 0.5) throw new Error(`in a narrow window the note (top ${narrow.toastTop}) covers the view (bottom ${narrow.contentBottom})`);
  await page.setViewportSize(wide);
  await dismissNotes();
  await page.waitForFunction(() => (getComputedStyle(document.documentElement).getPropertyValue('--note-room') || '0px').trim() === '0px');

  t.step = 'defect (d): deleting a task that carries a budget says so before deleting';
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

  t.step = 'defect (g): the widgets of the dashboard are reordered by drag and drop, the buttons staying';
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

  t.step = 'generic: TRACKER-CONCEPTS-AND-UNEXPLAINED-DISABLED-COMMANDS-IN-GENERIC-PACK the palette offers no gesture of something the pack does not have, and a greyed command says what to do first';
  await page.click(testId('open-palette'));
  await page.waitForSelector(testId('palette'));
  const offered = new Map();
  for (const typed of ['', 'a', 'e', 'i', 'o', 'u', 'fourn', 'bons', 'devise', 'classeur', 'clos', 'niveau du type', 'modèle', 'écriture']) {
    await page.fill(testId('palette-input'), typed);
    const lines = await page.evaluate(() => [...document.querySelectorAll('[data-testid="palette"] [role="option"]')].map((item) => ({
      id: item.dataset.paletteId, off: item.getAttribute('aria-disabled') === 'true', title: item.querySelector('.palette__title')?.textContent ?? '', reason: item.querySelector('.palette__reason')?.textContent ?? '',
    })));
    for (const line of lines) offered.set(line.id, line);
  }
  await page.keyboard.press('Escape');
  await gone(testId('palette'));
  const foreign = ['guide.suppliers', 'guide.lines', 'guide.dates', 'budget.orders.check', 'budget.currencies', 'budget.corrections', 'archive.workbook', 'work.levelChange', 'work.applyTemplate', 'work.subset']
    .filter((id) => offered.has(`command:${id}`));
  if (foreign.length > 0) throw new Error(`the generic palette offers gestures its pack does not have: ${foreign.join(', ')}`);
  const mute = [...offered.values()].filter((line) => line.off && (line.reason.trim() === '' || line.reason.trim() === line.title.trim())).map((line) => line.id);
  if (mute.length > 0) throw new Error(`greyed without a reason of their own: ${mute.join(', ')}`);

  t.step = 'generic: printing shows the view alone; the command opens the printing of the browser';
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  await runFromPalette('Imprimer');
  if (!(await page.evaluate(() => window.__printed === true))) throw new Error('the print command does not print');
  await page.emulateMedia({ media: 'print' });
  const chrome = await page.evaluate(() => ['.rail', '.topbar'].map((selector) => getComputedStyle(document.querySelector(selector)).display));
  if (chrome.some((display) => display !== 'none')) throw new Error(`the chrome is printed: ${chrome.join(', ')}`);
  await page.emulateMedia({ media: 'screen' });

  t.step = 'generic: the keyboard sheet lists the shortcuts of the commands, as the user set them';
  await page.keyboard.press('Control+/');
  await page.waitForSelector(testId('keys-sheet'));
  if (Number(await page.getAttribute(testId('keys-sheet'), 'data-count')) < 8) throw new Error('the keyboard sheet lists too few shortcuts');
  await page.waitForSelector(`${testId('keys-sheet')} [data-command="shell.palette"][data-keys="Ctrl+K"]`);
  await page.waitForSelector(`${testId('keys-sheet')} [data-command="shell.menu"][data-keys="Alt+M"]`);
  await page.click(testId('keys-close'));
  await gone(testId('keys-dialog'));

  t.step = 'generic: About gives the version of the build and the storage used';
  await runControl('Espace de travail', 'helpAbout');
  await expectText(testId('about-version'), version);
  await expectText(testId('about-pack'), 'generic v');
  if (!/\d{4}/.test(await textOf(testId('about-builtOn')))) throw new Error(`build date: ${await textOf(testId('about-builtOn'))}`);
  if (!/\d (o|B|KB|MB)/.test(await textOf(testId('about-storage')))) throw new Error(`storage usage: ${await textOf(testId('about-storage'))}`);
  await page.click(testId('about-close'));
  await gone(testId('about-dialog'));

  t.step = 'generic: a copy is saved as a file named as a copy, from the menu and with Ctrl+S (F-APP-05)';
  const [byKey] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+S')]);
  if (!/ - copie \d{4}-\d{2}-\d{2}\.jalons\.json$/.test(byKey.suggestedFilename())) throw new Error(`Ctrl+S saves ${byKey.suggestedFilename()}`);
  await dismissNotes();
  await openMenu('Espace de travail');
  const [copy] = await Promise.all([page.waitForEvent('download'), page.click(testId('control-fileCopy'))]);
  if (!/ - copie \d{4}-\d{2}-\d{2}\.jalons\.json$/.test(copy.suggestedFilename())) throw new Error(`the copy is named ${copy.suggestedFilename()}`);
  const copyPath = await copy.path();
  await dismissNotes();

  t.step = 'generic: a workspace written by a newer application says so at the opening (single-file notice)';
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
}
