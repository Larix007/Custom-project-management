// End-to-end smoke test of the checkpoints, the agenda and the templates, on
// both packs. Generic: phases and approval gates on the board, a gate that
// holds the next phase until it is decided in its drawer, the agenda of the
// tasks, the project saved as a template and a project created from it.
// Tracker: the Milestones computed from the template DEFAULT, their filters
// and their template editor, the proposed Phase Template applied, the Agenda.
// Run after a build: npm run build && node tools/smoke-checkpoints.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-checkpoints: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');
const testId = (id) => `[data-testid="${id}"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;

async function open(locale) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  page.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  await page.goto(url);
  return context;
}
const textOf = async (selector) => (await page.innerText(selector)).replace(/\s+/g, ' ').trim();
const expectText = async (selector, text) => {
  await page.waitForFunction(([at, wanted]) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(wanted), [selector, text]).catch(async () => {
    throw new Error(`expected "${text}" in ${selector}, found "${await textOf(selector).catch(() => '(nothing)')}"`);
  });
};
const command = async (typed, id) => {
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.keyboard.type(typed);
  await page.click(`[data-palette-id="command:${id}"]`);
};
const view = async (projectHash, id) => { await page.evaluate((hash) => { location.hash = hash; }, `${projectHash}/${id}`); };
const submit = async (form) => {
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId(form), { state: 'detached' });
};
const choose = async (field, label) => {
  await page.click(`#${field}`);
  await page.click(`[role="option"]:has-text("${label}")`);
};
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

try {
  // ───────────── Generic pack: phases, approval gates, agenda, project templates ─────────────
  let context = await open('fr-FR');
  step = 'generic: a project, two phases and a gate on the board';
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const generic = await page.evaluate(() => location.hash.split('/').slice(0, 3).join('/'));
  await view(generic, 'lifecycle');
  for (const name of ['Cadrage', 'Travaux']) {
    await page.click(testId('gates-add-phase'));
    await page.waitForSelector(testId('form-phase'));
    await page.fill('#form-phase-name', name);
    await submit('form-phase');
    await expectText(testId('gates-board'), name);
  }
  await page.click(`${testId('gates-board')} section:nth-of-type(1) ${testId('gates-add-gate')}`);
  await page.waitForSelector(testId('form-gate'));
  await page.fill('#form-gate-name', 'Go travaux');
  await submit('form-gate');
  await expectText(`${testId('gates-board')} section:nth-of-type(1)`, 'Go travaux');
  await expectText(testId('gate-strip'), 'Go travaux');

  step = 'generic: the gate holds the next phase back';
  await expectText(`${testId('gates-board')} section:nth-of-type(2)`, 'Retenue par le gate « Go travaux »');

  step = 'generic: the drawer of the gate: a criterion ticked in place, approve refused until then, a decision with its history';
  await page.click(`${testId('gates-board')} .gate-chip`);
  await page.waitForSelector(testId('gate-drawer'));
  await expectText(testId('gate-blocks'), 'retient la phase suivante');
  await page.fill(`${testId('gate-criteria')} input.input`, 'Devis signé');
  await page.keyboard.press('Enter');
  await expectText(testId('gate-criteria'), '0 sur 1');
  if (!(await page.isDisabled(testId('gate-decide-approve')))) throw new Error('Approve is offered while a criterion is not met');
  await page.check(`${testId('gate-criteria')} input[type="checkbox"]`);
  await expectText(testId('gate-criteria'), '1 sur 1');
  await page.waitForSelector(`${testId('gate-decide-approve')}:not([disabled])`);
  await page.click(testId('gate-decide-conditions'));
  await page.waitForSelector('text=Cette décision demande un commentaire');
  await page.fill('#gate-comment', 'Budget à confirmer');
  await page.click(testId('gate-decide-conditions'));
  await expectText(testId('gate-drawer'), 'Approuvé sous conditions');
  await expectText(testId('gate-history'), 'Budget à confirmer');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('gate-drawer'), { state: 'detached' });
  await page.waitForFunction((selector) => !(document.querySelector(selector)?.textContent ?? '').includes('Retenue par'), `${testId('gates-board')} section:nth-of-type(2)`);

  step = 'generic: the agenda shows a task due soon, and postpones its follow-up';
  await view(generic, 'tasks');
  await page.waitForSelector(testId('view-tasks'));
  await page.fill(`${testId('view-tasks')} ${testId('grid-add')}`, 'Plans');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${testId('view-tasks')} tbody tr[data-row-id]`);
  await page.click(`${testId('view-tasks')} tbody tr[data-row-id] td[data-column="due"]`);
  await page.keyboard.type(day(5));
  await page.keyboard.press('Enter');
  await view(generic, 'agenda');
  await page.waitForSelector(testId('agenda-view'));
  await expectText(testId('agenda-grid'), 'Plans');
  await expectText(testId('agenda-info'), '1 affiché');
  await page.click(`${testId('agenda-grid')} tbody tr[data-row-id] td[data-column="label"]`);
  await page.click(`${testId('agenda-postpone-button')}:not([disabled])`);
  await page.waitForSelector(testId('agenda-postpone'));
  await page.fill('#agenda-postpone-date', day(3));
  await page.click(testId('agenda-postpone-ok'));
  await page.waitForSelector(testId('agenda-postpone'), { state: 'detached' });
  await expectText(testId('agenda-grid'), 'Relance reportée');

  step = 'generic: the project saved as a template, a new project created from it';
  await view(generic, 'lifecycle');
  await page.click(testId('action-templates.saveProject'));
  await page.waitForSelector(testId('template-save'));
  await page.fill('#template-name', 'Chantier type');
  await page.click(testId('template-save-ok'));
  await page.waitForSelector(testId('template-save'), { state: 'detached' });
  await page.waitForSelector('text=Modèle « Chantier type » enregistré');
  await command('Nouveau projet depuis', 'project.fromTemplate');
  await page.waitForSelector(testId('template-create'));
  await expectText(testId('template-create'), '2 phases');
  await page.fill('#template-field-name', 'Maison Dupont');
  await page.fill('#template-field-code', 'DUP');
  await page.click(testId('template-create-ok'));
  await page.waitForSelector(testId('template-create'), { state: 'detached' });
  await page.waitForSelector(testId('project-page'));
  const created = await page.evaluate(() => location.hash.split('/').slice(0, 3).join('/'));
  if (created === generic) throw new Error('the new project is not shown');
  await view(created, 'lifecycle');
  await expectText(testId('gates-board'), 'Cadrage');
  await expectText(testId('gates-board'), 'Go travaux');
  await expectText(`${testId('gates-board')} section:nth-of-type(2)`, 'Retenue par le gate « Go travaux »');
  await context.close();

  // ───────────── Tracker pack: Milestones, their templates, the Phase Template applied, the Agenda ─────────────
  context = await open('en-US');
  step = 'tracker: a project with one PN Level';
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  // The project follows the template DEFAULT from its creation: what it misses is announced, nothing is blocked.
  await page.waitForSelector('text=With this Milestone template');
  const tracker = await page.evaluate(() => location.hash.split('/').slice(0, 3).join('/'));
  await page.evaluate(() => { location.hash = '#/settings/records/part'; });
  await page.click(testId('records-add'));
  await page.fill('#form-part-number', '0332417130');
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await view(tracker, 'pnSchedule');
  await page.click(testId('matrix-add-line'));
  await page.waitForSelector(testId('form-transition'));
  await choose('form-transition-part', '0332417130');
  await submit('form-transition');

  step = 'tracker: the Milestones of the template DEFAULT, computed; the Show filter and the lines above';
  await view(tracker, 'milestones');
  await page.waitForSelector(testId('checkpoints-view'));
  await page.waitForFunction((selector) => document.querySelectorAll(`${selector} tbody tr[data-row-id]`).length === 7, testId('checkpoints-grid'));
  await expectText(testId('checkpoints-info'), 'Show: All Milestones | Project: P-100 - Alpha | 7 of 7 Milestone(s)');
  await expectText(testId('checkpoints-grid'), 'No Closing Activity');
  await page.click(testId('checkpoints-show-MISSING'));
  await expectText(testId('checkpoints-info'), 'Show: Missing Required');
  await page.click(testId('checkpoints-show-MISSING'));
  await expectText(testId('checkpoints-info'), 'Show: All Milestones');
  await page.click(testId('checkpoints-check'));
  await expectText('.dialog', 'Milestone template: Default (from catalogue)');
  await expectText('.dialog', 'With this Milestone template, 17 required activities are missing.');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.dialog', { state: 'detached' });

  step = 'tracker: the Milestone templates as a working copy: duplicate, save';
  await page.click(testId('checkpoints-templates'));
  await page.waitForSelector(testId('checkpoint-templates'));
  await page.click(testId('cp-duplicate'));
  await page.waitForSelector(testId('cp-template-TPL-01'));
  await page.fill('#cp-name', '');
  await page.click(testId('cp-save'));
  await expectText(testId('cp-problems'), 'The template TPL-01 has no name.');
  await page.fill('#cp-name', 'Light');
  await page.click(testId('cp-save'));
  await page.waitForSelector(testId('checkpoint-templates'), { state: 'detached' });
  await page.waitForSelector('text=Milestone templates saved.');

  step = 'tracker: the proposed Phase Template, previewed and applied to the project; the Milestones follow at once';
  await command('Templates and Act', 'templates.guide');
  await page.waitForSelector(testId('templates-guide'));
  await expectText(testId('guide-table'), 'eSync (proposed)');
  await expectText(testId('guide-preview'), 'What P-100 will receive from eSync');
  await page.click(testId('guide-create'));
  await page.waitForFunction(() => [...document.querySelectorAll('textarea')].some((area) => area.value.includes('it now follows eSync') && area.value.includes("Phase Template 'eSync' applied to project P-100.")));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('textarea').length === 0);
  await expectText(testId('guide-table'), '11 created');
  await page.click(`${testId('templates-guide')} .dialog__footer .btn:has-text("Close")`);
  await page.waitForSelector(testId('templates-guide'), { state: 'detached' });
  await expectText(testId('checkpoints-grid'), 'Undated');

  step = 'tracker: the Agenda, its line above, its weeks';
  await view(tracker, 'agenda');
  await page.waitForSelector(testId('agenda-view'));
  await expectText(testId('agenda-info'), 'everything overdue, plus the next');
  await expectText(testId('agenda-info'), 'without a date, to be dated in the Schedule');
  await page.fill('#agenda-weeks', '27');
  await page.keyboard.press('Enter');
  await page.waitForSelector('text=Type a whole number of weeks between 1 and 26.');
  await page.fill('#agenda-weeks', '8');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#agenda-weeks')?.value === '8');
  await context.close();

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-checkpoints: ok (generic: gates board, blocking gate, decision in the drawer, agenda and follow-up, project template; tracker: Milestones, filters, template editor, Phase Template applied, Agenda).');
} catch (error) {
  console.error(`smoke-checkpoints: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
