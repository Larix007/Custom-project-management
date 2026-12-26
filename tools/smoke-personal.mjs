// End-to-end smoke test of what each user arranges for himself (architecture
// § 8 bis D), on the built single file: a personal view and a shared one are
// saved, another profile sees only the shared one; a shortcut is changed in
// the preferences - a taken one is reported - and used; a widget is added to
// the dashboard and is still there after a reload, for that profile only.
// Run after a build: npm run build && node tools/smoke-personal.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:personal: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const TASKS = testId('view-tasks');
const switcher = `${TASKS} ${testId('view-switcher')}`;
const menuItem = (id) => `[role="menuitem"][data-command="${id}"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' });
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
  const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  const attribute = (selector, name, value) => page.waitForFunction(
    ({ selector: at, name: attr, value: wanted }) => document.querySelector(at)?.getAttribute(attr) === wanted, { selector, name, value },
  );
  const profileIs = (name) => page.waitForSelector(`${testId('profile')}[data-profile="${name}"]`);
  /** The names of the views the menu of the list offers (the delivered one aside). */
  const offeredViews = async () => {
    await page.click(`${switcher} ${testId('view-menu')}`);
    await page.waitForSelector(menuItem('saveAs'));
    const names = await page.locator('[role="menuitem"][data-command^="apply:"]').allInnerTexts();
    await page.keyboard.press('Escape');
    return names.map((name) => name.trim());
  };
  const saveViewAs = async (name, shared) => {
    await page.click(`${switcher} ${testId('view-menu')}`);
    await page.click(menuItem('saveAs'));
    await page.waitForSelector(testId('view-save-as'));
    await page.fill('#view-name', name);
    if (shared) await page.click(`${testId('view-save-as')} label.toggle`);
    await page.click(testId('view-save-as-ok'));
    await page.waitForSelector(testId('view-save-as'), { state: 'detached' });
    await attribute(switcher, 'data-view', name);
    await attribute(switcher, 'data-modified', 'false');
  };
  const openTasks = async (hash) => {
    await page.evaluate((target) => { location.hash = target; }, hash);
    await page.waitForSelector(switcher);
  };

  step = 'first run: the profile is asked, the workspace opens under it';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  if ((await page.inputValue(testId('first-run-name'))) !== 'Moi') throw new Error('the first-run screen does not propose a name');
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await profileIs('Moi');

  step = 'a project and two tasks';
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Projet des vues');
  await page.fill('#form-project-code', 'VUES');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = await page.evaluate(() => location.hash);
  for (const title of ['Bravo', 'Alpha']) {
    await page.fill(`${TASKS} ${testId('grid-add')}`, title);
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction((selector) => document.querySelectorAll(`${selector} tbody tr[data-row-id]`).length === 2, TASKS);

  step = 'saved views: the delivered view, then a change shows "(modifié)"';
  await attribute(switcher, 'data-view', 'Standard');
  await attribute(switcher, 'data-modified', 'false');
  await page.click(`${TASKS} th[data-column="title"] .grid__title`);
  await attribute(switcher, 'data-modified', 'true');
  if (!(await page.innerText(switcher)).includes('(modifié)')) throw new Error('the change of the view is not written');

  step = 'saved views: a personal view, then a shared one';
  await saveViewAs('Ma vue triée', false);
  await page.click(`${TASKS} th[data-column="title"] .grid__title`);
  await attribute(switcher, 'data-modified', 'true');
  await saveViewAs('Vue équipe', true);
  const mine = await offeredViews();
  if (!mine.some((name) => name.includes('Ma vue triée')) || !mine.some((name) => name.includes('Vue équipe'))) throw new Error(`views offered to their owner: ${mine.join(' | ')}`);

  step = 'saved views: a name already taken is refused, in place';
  await page.click(`${switcher} ${testId('view-menu')}`);
  await page.click(menuItem('saveAs'));
  await page.fill('#view-name', 'ma vue triée');
  await page.click(testId('view-save-as-ok'));
  await page.waitForSelector(`${testId('view-save-as')} [role="alert"], ${testId('view-save-as')} .field__error`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('view-save-as'), { state: 'detached' });

  step = 'saved views: the view shown is still shown after a reload';
  await saved();
  await page.reload();
  await page.waitForSelector(switcher);
  await attribute(switcher, 'data-view', 'Vue équipe');

  step = 'profiles: a second profile is created and used';
  await page.click(testId('profile-menu'));
  await page.click(menuItem('profiles'));
  await page.waitForSelector(testId('prefs-profile'));
  await page.fill(testId('profile-new'), 'Alice');
  await page.click(testId('profile-create'));
  await profileIs('Alice');
  await page.waitForSelector(`${testId('profile-row')}[data-name="Alice"][data-current="true"]`);

  step = 'saved views: the other profile sees the shared view, not the personal one';
  await openTasks(projectHash);
  await attribute(switcher, 'data-view', 'Standard');
  const hers = await offeredViews();
  if (hers.some((name) => name.includes('Ma vue triée'))) throw new Error('a personal view is offered to another profile');
  if (!hers.some((name) => name.includes('Vue équipe'))) throw new Error(`the shared view is not offered to another profile: ${hers.join(' | ')}`);
  await page.click(`${switcher} ${testId('view-menu')}`);
  await page.click('[role="menuitem"][data-command^="apply:"]:has-text("Vue équipe")');
  await attribute(switcher, 'data-view', 'Vue équipe');

  step = 'shortcuts: a shortcut already taken is reported, nothing changes';
  await page.evaluate(() => { location.hash = '#/preferences/shortcuts'; });
  await page.waitForSelector(testId('prefs-shortcuts'));
  // The commands are the shared grid: it draws the rows in sight, so the command is searched before it is read.
  await page.fill(`${testId('prefs-shortcuts')} input[type="search"]`, 'Tableau de bord');
  const dashboardKey = `${testId('shortcut-row')}[data-command="nav.dashboard"] ${testId('shortcut-input')}`;
  await page.waitForSelector(dashboardKey);
  const delivered = await page.getAttribute(dashboardKey, 'data-shortcut');
  await page.focus(dashboardKey);
  await page.keyboard.press('Alt+1');
  await page.waitForSelector(testId('shortcut-clash'));
  await page.click(`${testId('shortcut-clash')} button >> nth=1`);
  await page.waitForSelector(testId('shortcut-clash'), { state: 'detached' });
  await attribute(dashboardKey, 'data-shortcut', delivered);

  step = 'shortcuts: a new shortcut is given to a command, and used';
  await page.focus(dashboardKey);
  await page.keyboard.press('Control+Alt+B');
  await attribute(dashboardKey, 'data-shortcut', 'Ctrl+Alt+B');
  await attribute(`${testId('shortcut-row')}[data-command="nav.dashboard"]`, 'data-changed', 'true');
  await page.click(testId('rail-projects'));
  await page.waitForSelector(testId('projects-page'));
  await page.keyboard.press('Control+Alt+B');
  await page.waitForSelector(testId('dashboard-page'));

  step = 'dashboard: a widget is added, and written in';
  const widgets = `${testId('dashboard-home')} ${testId('widget')}`;
  const before = await page.locator(widgets).count();
  if (before === 0) throw new Error('the delivered dashboard is empty');
  await attribute(testId('dashboard-home'), 'data-personal', 'false');
  await page.click(testId('dashboard-arrange'));
  await page.click(testId('dashboard-add'));
  await page.click(menuItem('note'));
  await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count, { selector: widgets, count: before + 1 });
  await attribute(testId('dashboard-home'), 'data-personal', 'true');
  await page.fill(testId('widget-note-text'), 'Relancer le fournisseur');
  await page.click(testId('dashboard-arrange'));

  step = 'dashboard: the keyboard moves and resizes a widget';
  await page.click(testId('dashboard-arrange'));
  const note = `${widgets}[data-widget="note"]`;
  const columns = Number(await page.getAttribute(note, 'data-columns'));
  await page.focus(`${note} ${testId('widget-wider')}`);
  await page.keyboard.press('Enter');
  await attribute(note, 'data-columns', String(columns + 1));
  await page.focus(`${note} ${testId('widget-earlier')}`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(({ selector, count }) => {
    const all = Array.from(document.querySelectorAll(selector));
    return all.findIndex((element) => element.getAttribute('data-widget') === 'note') === count - 1;
  }, { selector: widgets, count: before });
  await page.click(testId('dashboard-arrange'));

  step = 'dashboard: after a reload the widget and the shortcut are still there';
  await saved();
  await page.reload();
  await page.waitForSelector(testId('dashboard-page'));
  await profileIs('Alice');
  if ((await page.locator(widgets).count()) !== before + 1) throw new Error('the added widget was lost by the reload');
  if ((await page.inputValue(testId('widget-note-text'))) !== 'Relancer le fournisseur') throw new Error('the text of the note was lost by the reload');
  await page.click(testId('rail-projects'));
  await page.waitForSelector(testId('projects-page'));
  await page.keyboard.press('Control+Alt+B');
  await page.waitForSelector(testId('dashboard-page'));

  step = 'profiles: back to the first profile, which has its own views, shortcuts and dashboard';
  await page.click(testId('profile-menu'));
  await page.click('[role="menuitem"]:has-text("Moi")');
  await profileIs('Moi');
  await page.waitForSelector(testId('dashboard-page'));
  if ((await page.locator(widgets).count()) !== before) throw new Error('the dashboard of a profile shows the widget of another');
  await page.click(testId('rail-projects'));
  await page.waitForSelector(testId('projects-page'));
  await page.keyboard.press('Control+Alt+B');
  await page.waitForTimeout(300);
  if ((await page.locator(testId('dashboard-page')).count()) !== 0) throw new Error('the shortcut of a profile works for another');
  await openTasks(projectHash);
  await attribute(switcher, 'data-view', 'Vue équipe');
  const back = await offeredViews();
  if (!back.some((name) => name.includes('Ma vue triée'))) throw new Error('the personal view of the first profile is gone');

  step = 'no error on the way';
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:personal: ok (first-run profile; a personal and a shared view saved, "(modifié)" shown, a taken name refused, the view kept after a reload;'
    + ' a second profile sees the shared view only; a taken shortcut reported, a new one given and used; a widget added, written in, moved and resized'
    + ' from the keyboard, kept after a reload; the first profile keeps its own views, shortcuts and dashboard)');
} catch (error) {
  console.error(`smoke:personal: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
