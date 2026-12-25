// End-to-end smoke test of the planning: in a generic workspace, two tasks, then
// "Update All - From First Date" from the command palette: the preview shows the
// date it would write, confirming writes it in one gesture that Undo takes back;
// the options of the planning are edited and saved; a baseline is taken, listed
// Intact and compared with the current dates.
// Run after a build: npm run build && node tools/smoke-planning.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-planning: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const taskRows = `${testId('view-tasks')} tbody tr[data-row-id]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  const textOf = async (selector) => (await page.innerText(selector)).replace(/\s+/g, ' ').trim();
  const expectText = async (selector, text) => {
    const shown = await textOf(selector);
    if (!shown.includes(text)) throw new Error(`expected "${text}" in ${selector}, found "${shown}"`);
  };
  /** Runs a command from the palette, as a user who types its name. */
  const command = async (typed, id) => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector(testId('palette'));
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  /** Waits until the due date of the task of this title shows this date (null: no date at all). */
  const due = (title, wanted) => page.waitForFunction(([selector, name, date]) => {
    const row = [...document.querySelectorAll(selector)].find((candidate) => candidate.querySelector('td[data-column="title"]')?.textContent?.includes(name));
    const shown = row?.querySelector('td[data-column="due"]')?.textContent ?? '';
    return row !== undefined && (date === null ? !shown.includes('20') : shown.includes(date));
  }, [taskRows, title, wanted]);
  const task = async (title, count) => {
    await page.fill(`${testId('view-tasks')} ${testId('grid-add')}`, title);
    await page.keyboard.press('Enter');
    await page.waitForFunction(([selector, wanted]) => document.querySelectorAll(selector).length === wanted, [taskRows, count]);
  };

  step = 'a generic workspace with a project and two tasks, the first one dated';
  await page.goto(url);
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  await task('Plans', 1);
  await page.click(`${taskRows} td[data-column="due"]`);
  await page.keyboard.type('15/01/2027');
  await page.keyboard.press('Enter');
  await due('Plans', '2027-01-15');
  await task('Fondations', 2);

  step = 'Update All - From First Date: the preview, nothing written yet';
  await command('Tout mettre', 'planning.all.first');
  await page.waitForSelector(testId('planning-preview'));
  // Friday 2027-01-15 + one working day (no load estimated): Monday the 18th.
  await expectText(testId('planning-rows'), 'Fondations (aucune) 2027-01-18');
  await expectText(testId('planning-preview'), '1 date(s) seront remplacées. Sur 1 projet(s). Continuer ?');
  await due('Fondations', null);

  step = 'confirming writes the date in one gesture; Undo takes it back';
  await page.click(`${testId('planning-preview')} .btn--primary`);
  await page.waitForSelector(testId('planning-preview'), { state: 'detached' });
  await due('Fondations', '2027-01-18');
  await saved();
  await page.click(testId('undo'));
  await due('Fondations', null);

  step = 'the options of the planning: a day off changes the calculation';
  await command('Options de planif', 'planning.options');
  await page.waitForSelector(testId('planning-options'));
  await page.fill(testId('planning-holidays'), '2027-01-18');
  await page.click(`${testId('planning-options')} .btn--primary`);
  await page.waitForSelector(testId('planning-options'), { state: 'detached' });
  await command('Tout mettre', 'planning.all.first');
  await expectText(testId('planning-rows'), 'Fondations (aucune) 2027-01-19');
  await page.click(`${testId('planning-preview')} .btn--primary`);
  await due('Fondations', '2027-01-19');

  step = 'take a baseline';
  await command('Prendre une r', 'planning.baseline.take');
  await page.waitForSelector(testId('planning-take-baseline'));
  await page.fill(testId('planning-baseline-name'), 'Lancement');
  await page.click(`${testId('planning-take-baseline')} .btn--primary`);
  await page.waitForSelector(testId('planning-take-baseline'), { state: 'detached' });
  await page.waitForSelector('text=Référence prise : version 1 du projet Chantier, 2 ligne(s) figée(s).');
  await page.keyboard.press('Enter');

  step = 'the versions of the project, and the comparison with the current dates';
  await command('Références du', 'planning.baseline.list');
  await page.waitForSelector(testId('planning-baselines'));
  await expectText(testId('planning-versions'), 'Lancement');
  await expectText(testId('planning-versions'), 'Intacte');
  await page.click(`${testId('planning-baselines')} button:has-text("Comparer")`);
  await page.waitForSelector(testId('planning-comparison'));
  await expectText(testId('planning-comparison'), 'Fondations 2027-01-19 2027-01-19 0');
  await expectText(testId('planning-comparison'), 'Ajoutés : 0 | Retirés : 0');
  await saved();

  step = 'F-SCH-34 the Dependencies window: the lines of the projects, a line with its items (float, critical), read only';
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('planning-baselines'), { state: 'detached' }).catch(() => undefined);
  await command('Dépendances', 'planning.dependencies');
  await page.waitForSelector(testId('deps'));
  // A task is selected: the window opens on its line; "< Lignes" shows the lines of every project.
  await expectText(testId('deps-title'), 'Chantier');
  await expectText(testId('deps-items'), 'Fondations');
  await expectText(testId('deps-items'), '2027-01-19');
  await page.waitForSelector(testId('deps-go'));
  await page.click(testId('deps-lines-back'));
  await expectText(testId('deps-title'), 'Choisir une ligne');
  await expectText(testId('deps-lines'), 'Chantier');
  await page.click(testId('deps-open'));
  await page.waitForSelector(testId('deps-items'));
  await page.click(testId('deps-close'));
  await page.waitForSelector(testId('deps'), { state: 'detached' });

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-planning: ok (preview before write, one undoable gesture, options edited in the application, baseline taken, listed and compared, Dependencies window).');
} catch (error) {
  console.error(`smoke-planning: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT) await browser.contexts()[0]?.pages()[0]?.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
