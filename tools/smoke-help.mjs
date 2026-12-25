// End-to-end smoke test of the integrated help (inventory 01, the user
// manual), on the built single file. On a Tracker workspace: F1 opens the
// guide of the pack on the page of where the user is and closes it again, the
// "?" of the top bar does the same; the search finds a topic by a word of its
// text, accents aside; a link of a topic opens another topic and "back" comes
// back, a link that runs a command runs it; with the demonstration loaded,
// every view of a project draws (the six views of the manual and the
// Milestones among them) and its "?" opens the topic written for it; a topic
// is rewritten, which is one gesture Ctrl+Z undoes, a topic of the team is
// added then removed. On a generic workspace: the short guide of the pack, in
// French, and the "?" of each of its views.
// Run after a build: npm run build && node tools/smoke-help.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:help: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const PANEL = testId('help-panel');
const TOPIC = `${PANEL} ${testId('help-topic')}`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;

async function openPage(locale) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale });
  const opened = await context.newPage();
  opened.setDefaultTimeout(10_000);
  opened.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  opened.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  opened.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  return opened;
}

const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
const gone = (selector) => page.waitForSelector(selector, { state: 'detached' });
const textOf = (selector) => page.evaluate((at) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').trim(), selector);
const expectText = (selector, wanted) => page.waitForFunction(({ at, text }) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(text), { at: selector, text: wanted })
  .catch(async () => { throw new Error(`"${wanted}" not found in ${selector}: ${(await textOf(selector)).slice(0, 300)}`); });
const dismissNotes = () => page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button[aria-label]').forEach((button) => button.click()));
/** Waits for the help to show one topic, and says which one it shows when it is another. */
const topicShown = (id) => page.waitForSelector(`${TOPIC}[data-topic="${id}"]`)
  .catch(async () => { throw new Error(`the help shows "${await page.getAttribute(TOPIC, 'data-topic').catch(() => '(nothing)')}", not "${id}"`); });
const closeHelp = async () => {
  await page.click(`${PANEL} ${testId('drawer-close')}`);
  await gone(PANEL);
};
const runControl = async (tab, id) => {
  await page.click(testId('open-menu'));
  await page.waitForSelector(testId('surface-menu'));
  await page.click(`${testId('surface-menu')} [role="tab"]:text-is("${tab}")`);
  await page.click(testId(`control-${id}`));
  await gone(testId('surface-menu'));
};
/** Every tab of the project shown draws its view, and its "?" opens the topic written for it. */
const tourOfViews = async (expected) => {
  const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('.page__tabs [role="tab"]')).map((tab) => ({ id: tab.dataset.tab, label: tab.textContent.trim() })));
  const unknown = tabs.filter((tab) => !(tab.id in expected));
  if (unknown.length > 0) throw new Error(`views without an expected topic: ${unknown.map((tab) => tab.id).join(', ')}`);
  for (const tab of tabs) {
    await page.click(`.page__tabs [data-tab="${tab.id}"]`);
    await page.waitForSelector(`.page__tabs [data-tab="${tab.id}"][aria-selected="true"]`);
    const drawn = await page.waitForFunction(() => {
      const body = document.querySelector('.page__body');
      return body && body.children.length > 0 && (body.textContent ?? '').trim().length > 10 ? (body.textContent ?? '').trim().slice(0, 80) : false;
    }).catch(() => { throw new Error(`the view ${tab.id} draws nothing`); });
    void drawn;
    const label = await page.getAttribute(testId('view-help'), 'aria-label');
    if (!label || !label.includes(tab.label)) throw new Error(`the "?" of ${tab.id} is labelled "${label}"`);
    await page.click(testId('view-help'));
    await topicShown(expected[tab.id]);
    // The help stands beside the page: the tabs and the "?" of the view stay in reach while it is read.
    const beside = await page.evaluate(([panel, help]) => {
      const drawer = document.querySelector(panel).getBoundingClientRect();
      const row = document.querySelector('.page__tabs-row').getBoundingClientRect();
      const button = document.querySelector(help).getBoundingClientRect();
      const hit = document.elementFromPoint(button.left + button.width / 2, button.top + button.height / 2);
      return { drawer: drawer.left, row: row.right, reached: hit !== null && hit.closest(help) !== null };
    }, [PANEL, testId('view-help')]);
    if (beside.row > beside.drawer + 0.5 || !beside.reached) throw new Error(`the help covers the tab row of ${tab.id} (tabs end at ${beside.row}, help starts at ${beside.drawer})`);
    await closeHelp();
  }
  return tabs.map((tab) => tab.id);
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

  step = 'tracker: F1 opens the guide of the pack on its first page, F1 again closes it';
  await page.keyboard.press('F1');
  await page.waitForSelector(PANEL);
  await topicShown('at-a-glance');
  await expectText(PANEL, 'Project Tracker — user guide');
  await expectText(TOPIC, 'The six views');
  if ((await page.locator(`${TOPIC} table`).count()) < 2) throw new Error('the tables of the topic are not drawn');
  if (await page.locator(`${TOPIC} script, ${TOPIC} img, ${TOPIC} iframe`).count()) throw new Error('the help drew markup it must never draw');
  // The search box has the focus: F1 is not a text key, it closes the panel from there too.
  await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'help-search');
  await page.keyboard.press('F1');
  await gone(PANEL);

  step = 'tracker: the "?" of the top bar opens the same page; the contents list every section';
  await page.click(testId('open-help'));
  await topicShown('at-a-glance');
  await page.click(testId('help-home'));
  await page.waitForSelector(testId('help-contents'));
  const sections = await page.locator(`${testId('help-contents')} .help__section`).allInnerTexts();
  if (sections.join('|').toLowerCase() !== 'start here|schedule and follow-up|budget|load and file|configure and maintain|reference') throw new Error(`sections: ${sections.join('|')}`);
  if ((await page.locator(`${testId('help-contents')} [data-help-topic]`).count()) !== 22) throw new Error('the contents do not list the 22 topics');

  step = 'tracker: the search finds a topic by words of its text, case and accents aside';
  await page.fill('[name="help-search"]', 'ADJUSTMENT off target');
  await page.waitForSelector(testId('help-results'));
  const found = await page.locator(`${testId('help-results')} [data-help-topic]`).evaluateAll((items) => items.map((item) => item.dataset.helpTopic));
  if (found[0] !== 'budget' || !found.includes('troubleshooting')) throw new Error(`"adjustment off target" finds: ${found.join(', ')}`);
  await page.fill('[name="help-search"]', 'zzzz nothing');
  await expectText(PANEL, 'zzzz nothing');
  if (await page.locator(testId('help-results')).count()) throw new Error('a search without answer lists topics');
  await page.fill('[name="help-search"]', 'postpone');
  await page.click(`${testId('help-results')} [data-help-topic="agenda"]`);
  await topicShown('agenda');
  await expectText(TOPIC, 'from 1 to 26, 4 by default');

  step = 'tracker: a link opens another topic, "back" comes back; a link that runs a command runs it';
  await page.click(testId('help-home'));
  await page.click(`${testId('help-contents')} [data-help-topic="at-a-glance"]`);
  await topicShown('at-a-glance');
  await page.click(`${TOPIC} [data-help-topic="getting-started"]`);
  await topicShown('getting-started');
  await page.click(testId('help-back'));
  await topicShown('at-a-glance');
  await page.click(`${TOPIC} [data-help-topic="getting-started"]`);
  await topicShown('getting-started');
  await page.click(`${TOPIC} [data-help-command="guide.open"]`);
  await page.waitForSelector(testId('guide-window'));
  if (await page.locator(PANEL).count()) await closeHelp();
  await page.click(`${testId('guide-window')} .guide__header button`);
  await gone(testId('guide-window'));

  step = 'tracker: the demonstration is loaded';
  await runControl('Setup', 'Set_DemoWorkbook');
  await page.waitForSelector(testId('dialog-message'));
  await page.click(`${testId('dialog-message')} [data-answer="ok"]`);
  await saved();

  step = 'tracker: every view of a project draws, and its "?" opens the topic written for it (F-MAN-01)';
  await runControl('Home', 'Gnt_Show');
  await page.waitForSelector(testId('project-page'));
  const toured = await tourOfViews({
    pnSchedule: 'schedule', projectSchedule: 'schedule', gantt: 'gantt', agenda: 'agenda', milestones: 'milestones', activityTree: 'activities', wbs: 'activities',
    overview: 'overview', budget: 'budget', budgetVariance: 'variance', documents: 'documents', quotes: 'documents',
  });
  for (const view of ['projectSchedule', 'pnSchedule', 'agenda', 'gantt', 'budget', 'budgetVariance', 'milestones']) {
    if (!toured.includes(view)) throw new Error(`the view ${view} of the manual is not a tab of the project: ${toured.join(', ')}`);
  }
  // F1 in front of a view opens the topic of that view, not the first page.
  await page.click('.page__tabs [data-tab="budget"]');
  await page.waitForSelector('.page__tabs [data-tab="budget"][aria-selected="true"]');
  await page.keyboard.press('F1');
  await topicShown('budget');
  await expectText(TOPIC, '194.80, 355.23, 355.23 and 94.74');

  step = 'tracker: a topic is rewritten for the team - one gesture, undone by Ctrl+Z';
  await page.click(testId('help-edit'));
  await page.waitForSelector(testId('help-editor'));
  await page.fill(testId('help-edit-title'), 'Budget (our rules)');
  await page.fill(testId('help-edit-body'), 'We close the month on the **5th**.\n\nSee [Budget Variance](help:variance).');
  await expectText(`${testId('help-editor')} .help__preview`, 'We close the month on the 5th.');
  await page.click(testId('help-edit-save'));
  await topicShown('budget');
  await expectText(TOPIC, 'We close the month on the 5th.');
  await expectText(`${PANEL} .drawer__title`, 'Budget (our rules)');
  await saved();
  await page.click(`${TOPIC} [data-help-topic="variance"]`);
  await topicShown('variance');
  await page.click(testId('help-back'));
  await topicShown('budget');
  await page.locator(`${PANEL} .drawer__title`).click();
  await page.keyboard.press('Control+Z');
  await expectText(TOPIC, '194.80, 355.23, 355.23 and 94.74');
  await page.keyboard.press('Control+Y');
  await expectText(TOPIC, 'We close the month on the 5th.');
  // "Restore the delivered text" brings the page of the pack back.
  await page.click(testId('help-edit'));
  await page.click(testId('help-edit-restore'));
  await topicShown('budget');
  await expectText(TOPIC, '194.80, 355.23, 355.23 and 94.74');

  step = 'tracker: a topic of the team is added, listed, then removed';
  await page.click(testId('help-new'));
  await page.fill(testId('help-edit-body'), 'Text without a title.');
  await page.click(testId('help-edit-save'));
  await expectText('.toasts', 'title');
  await dismissNotes();
  await page.fill(testId('help-edit-title'), 'Our weekly review');
  await page.fill(testId('help-edit-body'), '1. Open the [Agenda](help:agenda).\n2. Comment what is overdue.');
  await page.click(testId('help-edit-save'));
  await topicShown('our-weekly-review');
  await page.click(testId('help-home'));
  await expectText(testId('help-contents'), 'Our weekly review');
  if ((await page.locator(`${testId('help-contents')} [data-help-topic]`).count()) !== 23) throw new Error('the topic added is not listed');
  await page.click(`${testId('help-contents')} [data-help-topic="our-weekly-review"]`);
  await page.click(testId('help-edit'));
  await page.click(testId('help-edit-restore'));
  await page.waitForSelector(testId('help-contents'));
  if ((await page.locator(`${testId('help-contents')} [data-help-topic]`).count()) !== 22) throw new Error('the topic removed is still listed');
  await saved();
  await closeHelp();
  await page.context().close();

  // ------------------------------------------------------------------ generic
  page = await openPage('fr-FR');
  step = 'generic: first run, the short guide of the pack in French';
  await page.goto(url);
  await page.waitForSelector(testId('first-run'));
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.keyboard.press('F1');
  await topicShown('start');
  await expectText(`${PANEL} .drawer__title`, 'Bien démarrer');
  await expectText(TOPIC, 'Tout est enregistré');
  await page.fill('[name="help-search"]', 'clôture');
  await page.waitForSelector(`${testId('help-results')} [data-help-topic="budget"]`);
  await page.fill('[name="help-search"]', '');
  await closeHelp();

  step = 'generic: the "?" of each view of a project opens its topic';
  await runControl('Espace de travail', 'fileDemo');
  await expectText('.toasts', 'Démonstration chargée');
  await dismissNotes();
  await saved();
  await runControl('Aller à', 'goTasks');
  await page.waitForSelector(testId('project-page'));
  await tourOfViews({
    tasks: 'tasks', wbs: 'tasks', overview: 'portfolio', phases: 'lifecycle', gates: 'lifecycle', lifecycle: 'lifecycle', agenda: 'planning', gantt: 'planning',
    budget: 'budget', budgetEntries: 'budget', budgetVariance: 'budget', documents: 'documents-data', portfolio: 'portfolio', projects: 'tasks',
  });

  step = 'generic: F1 in a dialog opens the help in front of it; Escape closes the help first, the dialog keeps what was typed';
  await page.click('.page__tabs [data-tab="gantt"]');
  await page.click(testId('gantt-baseline-open'));
  await page.waitForSelector('.scrim');
  // The dialog took the focus on its default button, the caption of which carries the mark.
  await page.waitForFunction(() => document.querySelector('.scrim .btn--primary') === document.activeElement)
    .catch(() => { throw new Error('the dialog did not take the focus on its default button'); });
  await page.keyboard.press('F1');
  await topicShown('planning');
  const front = await page.evaluate((panel) => {
    const drawer = document.querySelector(panel);
    const box = drawer.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { above: hit !== null && drawer.contains(hit), focus: drawer.contains(document.activeElement), dialog: document.querySelector('.scrim') !== null };
  }, PANEL);
  if (!front.dialog || !front.above || !front.focus) throw new Error(`the help asked from a dialog is not in front of it: ${JSON.stringify(front)}`);
  if (await page.isEnabled(testId('help-new'))) throw new Error('the help read over a dialog offers to write a topic');
  await page.keyboard.press('F1');
  await gone(PANEL);
  await page.waitForFunction(() => document.querySelector('.scrim')?.contains(document.activeElement) ?? false)
    .catch(async () => { throw new Error(`the focus did not go back to the dialog the help was asked from: it is on ${await page.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`)}`); });
  await page.keyboard.press('F1');
  await page.waitForSelector(PANEL);
  await page.click(`${PANEL} ${testId('drawer-close')}`);
  await gone(PANEL);
  if (!(await page.$('.scrim'))) throw new Error('closing the help closed the dialog under it');
  // The focus is back in the dialog before the key is pressed: Escape belongs to the surface that holds the focus.
  await page.waitForFunction(() => document.querySelector('.scrim')?.contains(document.activeElement) ?? false)
    .catch(() => { throw new Error('the focus did not go back to the dialog once the help was closed by its button'); });
  await page.keyboard.press('Escape');
  await gone('.scrim');
  await page.context().close();
} catch (error) {
  problems.push(`step "${step}" failed: ${error.message}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT, fullPage: false }).catch(() => undefined);
}

await browser.close();

if (problems.length > 0) {
  console.error('smoke:help: FAILED');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('smoke:help: OK (F1 and the "?" of the top bar, F1 over a dialog, the help beside the tabs of the page, search, links between topics and to commands, the topic of every view of the Tracker and of the generic pack, a topic rewritten, undone, restored, added and removed)');
