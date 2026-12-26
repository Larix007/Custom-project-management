// End-to-end smoke test of the referentials and of the setup guide, on both
// packs. Tracker: the progress of Getting Started in the shell, its pages in
// order (a project, parts pasted as a list, PN Levels created from the parts
// in no project), the Ready page; the referential screens (an Activity Type
// whose code comes from its name, where used, verify configuration, export).
// Generic: the short onboarding of the pack and its widget on the dashboard.
// Run after a build: npm run build && node tools/smoke-config.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-config: dist/jalons.html is missing. Run "npm run build" first.');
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
  await page.waitForFunction(([at, wanted]) => [...document.querySelectorAll(at)].some((node) => (node.textContent ?? '').replace(/\s+/g, ' ').includes(wanted)), [selector, text]).catch(async () => {
    throw new Error(`expected "${text}" in ${selector}, found "${await textOf(selector).catch(() => '(nothing)')}"`);
  });
};
// A report window shows its text in a read-only box.
const expectReport = async (text) => {
  await page.waitForFunction((wanted) => [...document.querySelectorAll('textarea')].some((box) => box.value.includes(wanted)), text).catch(() => { throw new Error(`no report holds "${text}"`); });
};
const go = async (hash) => { await page.evaluate((to) => { location.hash = to; }, hash); };
const next = async (title) => { await page.click(testId('guide-next')); await expectText(testId('guide-title'), title); };

try {
  // ───────────── Tracker pack: Getting Started, then the referential screens ─────────────
  let context = await open('en-US');
  step = 'tracker: the shell shows the progress of the guide';
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('guide-chip'));
  await page.click(testId('guide-chip'));
  await expectText(testId('guide-window'), 'Getting Started');
  await expectText(testId('guide-title'), "Let's set up your first project");
  if ((await textOf(testId('guide-next'))) !== 'Start >') throw new Error('Welcome does not start with "Start >"');
  if ((await textOf(testId('guide-close'))) !== 'Not now') throw new Error('Welcome does not close with "Not now"');

  step = 'tracker: Source, by hand';
  await next('Do you have a WATS report for your project?');
  await page.click(testId('guide-choice-WATS'));
  await page.waitForFunction((id) => document.querySelector(id)?.checked === true, testId('guide-choice-WATS'));
  await next('Get your WATS report, then import it');
  if ((await textOf(testId('guide-next'))) !== 'Skip, enter by hand >') throw new Error('the WATS page does not offer to enter by hand');
  await page.click(testId('guide-back'));
  await page.click(testId('guide-choice-MANUAL'));
  await page.waitForFunction((id) => document.querySelector(id)?.checked === true, testId('guide-choice-MANUAL'));
  // Two answers given one after the other: one note with "Undo", not a pile of them, and it stands beside the guide.
  await page.waitForSelector(`${testId('toast')} .toast__action`);
  const notes = await page.evaluate(([note, guide]) => {
    const panel = document.querySelector(guide).getBoundingClientRect();
    const all = [...document.querySelectorAll(note)].map((node) => node.getBoundingClientRect());
    return { count: all.length, over: all.some((box) => box.left < panel.right && panel.left < box.right && box.top < panel.bottom && panel.top < box.bottom) };
  }, [testId('toast'), testId('guide-window')]);
  if (notes.count !== 1) throw new Error(`answering the guide twice shows ${notes.count} notes, not one`);
  if (notes.over) throw new Error('the note of an answer covers the guide');

  step = 'tracker: Step 1, a project added from the guide';
  await next('Step 1 — Projects');
  await expectText(testId('guide-empty'), 'No project yet: click Add project...');
  await page.click(testId('guide-action-add'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  await page.waitForSelector(testId('guide-done'));
  await expectText(testId('guide-records'), 'P-100');

  step = 'tracker: Step 2, parts pasted as a list';
  await next('Step 2 — Parts');
  if ((await textOf(testId('guide-next'))) !== 'Next: PN Levels >') throw new Error('Parts does not lead to PN Levels');
  await page.click(testId('guide-action-paste'));
  await page.waitForSelector(testId('paste-dialog'));
  await page.fill(testId('paste-box'), 'Part Number\tPart Description\n5520-240\tSEAL, O-RING\n5520-241 SEAL\n6101-007;HOUSING, FILTER\n5520-240\tSEAL');
  await page.click(testId('paste-run'));
  await page.waitForSelector(testId('paste-dialog'), { state: 'detached' });
  for (const wanted of ['Created: 2 part(s).', '5520-240: twice in the list.', 'Line 3: no tab, ; or ,']) await expectReport(wanted);
  await page.keyboard.press('Escape');
  await expectText(testId('guide-records'), '6101-007');

  step = 'tracker: Step 3, the new parts get their PN Level by themselves, once (R-CFG-40)';
  await next('Step 3 — PN Levels');
  await expectText(testId('guide-result'), "2 PN Levels created for P-100: remove those that don't belong.");
  await page.waitForSelector(testId('guide-done'));
  await page.keyboard.press('Control+z');
  await page.waitForSelector(testId('guide-done'), { state: 'detached' });
  await page.click(testId('guide-back'));
  await next('Step 3 — PN Levels');
  await expectText(testId('guide-empty'), 'No PN Level yet: click Add to give a project its parts.');

  step = 'tracker: Step 3, PN Levels created from the parts in no project';
  await page.click(testId('guide-action-add'));
  await page.waitForSelector(testId('guide-lines'));
  await page.click(testId('guide-lines-all'));
  await page.click(testId('guide-lines-add'));
  await page.waitForSelector(testId('guide-lines-empty'));
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('guide-lines'), { state: 'detached' });
  await page.waitForSelector(testId('guide-done'));

  step = 'tracker: the optional steps are set aside, the Ready page sums up';
  await next('Step 4 — Suppliers (optional)');
  await page.click(testId('guide-skip'));
  await expectText(testId('guide-title'), 'Step 5 — Templates and activities');
  await next('Step 6 — ECE estimate (optional)');
  // R-CFG-45: one row per ECE file of each project, "none" for a project without file; Edit ECE... is greyed there, Import ECE... opens the ECE import.
  await expectText(`${testId('guide-derived')} thead`, 'ECE file');
  await expectText(`${testId('guide-derived')} thead`, 'Estimated cost');
  await expectText(`${testId('guide-derived')} tbody`, 'none');
  await page.locator(`${testId('guide-derived')} tbody tr[data-row-id] td`).nth(1).click();
  await page.waitForFunction((id) => document.querySelector(id)?.getAttribute('aria-disabled') === 'true', testId('guide-action-editEce'));
  if ((await page.getAttribute(testId('guide-action-editEce'), 'title')) !== 'No ECE file in this row: nothing to edit.') throw new Error(`Edit ECE... on a row without file says "${await page.getAttribute(testId('guide-action-editEce'), 'title')}"`);
  await page.click(testId('guide-action-importEce'));
  await page.waitForSelector(testId('estimate-wizard'));
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('estimate-wizard'), { state: 'detached' });
  await next('Step 7 — Dates and lead times');
  await next('Your Schedule is ready');
  await expectText(testId('guide-summary'), 'Your tracker holds 1 project(s), 2 PN Level(s) and no activity yet.');
  await expectText(testId('guide-remaining'), '2 PN Level(s) have no supplier yet (optional)');
  await expectText(testId('guide-remaining'), '1 project(s) have no activity yet');
  if ((await textOf(testId('guide-close'))) !== 'Close') throw new Error('Ready does not close with "Close"');
  await page.click(testId('guide-close'));
  await page.waitForSelector(testId('guide-window'), { state: 'detached' });
  await page.waitForSelector(testId('guide-chip'));

  step = 'tracker: the referentials, grouped by the pack';
  await go('#/referentials/activityType');
  await page.waitForSelector(testId('referentials-page'));
  await expectText(testId('referentials-page'), 'Catalogue');
  await page.waitForSelector(testId('ref-nav-supplier'));
  await page.waitForSelector(testId('ref-nav-stage'));

  step = 'tracker: an Activity Type takes its code from its name';
  await page.click(`${testId('referential-list')} ${testId('records-add')}`);
  await page.fill('#form-activityType-name', 'Pilot Lot Review');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  await expectText(testId('referential-list'), 'Pilot Lot Review');

  step = 'tracker: verify configuration reports nothing on the delivered data';
  await page.click(testId('ref-check'));
  await page.waitForSelector(testId('checks-dialog'));
  await expectText(testId('checks-summary'), 'Nothing to report');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('checks-dialog'), { state: 'detached' });

  step = 'tracker: the delivered stages come back after a question';
  await go('#/referentials/stage');
  await page.click(`${testId('referential-list')} ${testId('records-add')}`);
  await page.fill('#form-stage-name', 'Ramp-up');
  // R-CFG-27: a stage without a colour is refused (Ref_Stages.StagesProblems: "the colour must read #RRGGBB"): the form stays open and says so.
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('drawer')} [aria-invalid="true"], ${testId('drawer')} .field__error`);
  const colour = page.locator('#form-stage-color');
  if ((await colour.getAttribute('type')) === 'color') await colour.evaluate((input) => { input.value = '#445566'; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); });
  else await colour.fill('#445566');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  await expectText(testId('referential-list'), 'Ramp-up');
  await page.click(testId('ref-restore'));
  await page.waitForSelector(testId('dialog-question'));
  if (!(await page.innerText(testId('dialog-question'))).includes('Put back the five default project stages?')) throw new Error(`the question reads "${await page.innerText(testId('dialog-question'))}"`);
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  await page.waitForFunction((id) => !(document.querySelector(id)?.textContent ?? '').includes('Ramp-up'), testId('referential-list'));
  await expectText(testId('referential-list'), 'Project Take over');

  step = 'tracker: export of a referential as a table';
  await go('#/referentials/part');
  await expectText(testId('referential-list'), '5520-240');
  await page.click(testId('ref-transfer'));
  await page.waitForSelector(testId('transfer-dialog'));
  await page.click(testId('transfer-show'));
  await page.waitForFunction((id) => (document.querySelector(id)?.value ?? '').includes('5520-240'), testId('transfer-box'));
  const table = await page.inputValue(testId('transfer-box'));
  if (!table.startsWith('Part Number\t')) throw new Error(`the export does not start with the labels of the fields: ${table.slice(0, 60)}`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('transfer-dialog'), { state: 'detached' });

  step = 'tracker: F-CFG-21 Add Activities picks several types into a Phase Template at once, asks the Substantiation Types of a type already there, one Ctrl+Z each';
  await go('#/referentials/phaseTemplate');
  await expectText(testId('referential-list'), 'eSync');
  await page.locator(`${testId('referential-list')} tbody tr[data-row-id] td`).nth(1).hover();
  await page.locator(testId('row-open')).first().click({ force: true });
  const activitiesTab = page.locator('.drawer__tabs [role="tab"]').nth(1);
  await activitiesTab.click();
  const itemsBefore = Number((await activitiesTab.innerText()).replace(/\D+/g, ''));
  const addActivities = `${testId('children-phaseTemplateItem')} ${testId('records-add')}`;
  await page.click(addActivities);
  await expectText(testId('pick-many'), 'Add Activities');
  await expectText(testId('pick-many-note'), "The active types of the catalogue not yet in 'eSync', by phase");
  const pickRows = page.locator(`${testId('pick-many')} tbody tr[data-row-id]`);
  // The boxes of the rows: the first click of a grid that had no focus selects the row clicked, and its box shows it.
  await pickRows.nth(0).locator('td.grid__gutter input').click();
  await pickRows.nth(1).locator('td.grid__gutter input').click();
  const ticked = await pickRows.evaluateAll((rows) => rows.filter((row) => row.querySelector('td.grid__gutter input')?.checked).length);
  if (ticked !== 2) throw new Error(`2 rows were ticked in Add Activities, ${ticked} boxes show it`);
  await page.click(testId('pick-many-add'));
  await expectText('[role="status"]', '2 activities added to the template.');
  await page.waitForFunction(([tab, wanted]) => (document.querySelectorAll(tab)[1]?.textContent ?? '').includes(String(wanted)), ['.drawer__tabs [role="tab"]', itemsBefore + 2]);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(([tab, wanted]) => (document.querySelectorAll(tab)[1]?.textContent ?? '').includes(String(wanted)), ['.drawer__tabs [role="tab"]', itemsBefore]);
  // A type the template holds for some Substantiation Types is offered again: its own are asked, an overlap is refused in place.
  await page.click(addActivities);
  await page.waitForSelector(testId('pick-many'));
  const heldRow = `${testId('pick-many')} tbody tr[data-row-id="DEV_RM_ALLOC"] td.grid__gutter`;
  for (let turn = 0; turn < 40; turn++) {
    const box = await page.locator(heldRow).boundingBox().catch(() => null);
    const grid = await page.locator(testId('pick-many-grid')).boundingBox();
    if (box && grid && box.y > grid.y + 40 && box.y + box.height < grid.y + grid.height - 50) break;
    await page.mouse.move(grid.x + grid.width / 2, grid.y + grid.height / 2);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(60);
  }
  await page.locator(`${heldRow} input`).click();
  await page.click(testId('pick-many-add'));
  await expectText(testId('pick-many-reserve'), 'New Activity For Substantiation Types');
  await expectText(testId('pick-many-reserve'), 'Raw Material Allocation (DEV_RM_ALLOC) is already in the template for: CR; CRAM; MD-CRAM; QS.');
  await page.click(testId('pick-many-answer'));
  await expectText(testId('pick-many-reserve'), 'Give the Substantiation Types of the new activity: DEV_RM_ALLOC is already in the template for the others.');
  await page.fill(testId('pick-many-values'), 'cram; reject');
  await page.click(testId('pick-many-answer'));
  await expectText(testId('pick-many-reserve'), 'a type comes once per Substantiation Type');
  await page.fill(testId('pick-many-values'), 'reject');
  await page.keyboard.press('Enter');
  await expectText('[role="status"]', '1 activity added to the template.');
  await page.waitForFunction(([tab, wanted]) => (document.querySelectorAll(tab)[1]?.textContent ?? '').includes(String(wanted)), ['.drawer__tabs [role="tab"]', itemsBefore + 1]);
  await page.keyboard.press('Control+z');
  await page.waitForFunction(([tab, wanted]) => (document.querySelectorAll(tab)[1]?.textContent ?? '').includes(String(wanted)), ['.drawer__tabs [role="tab"]', itemsBefore]);
  await page.keyboard.press('Escape');

  step = 'tracker: an option of a feature is changed in Configuration > Options, then put back';
  await go('#/configuration/options/variance');
  await page.waitForSelector(testId('config-options'));
  const option = `${testId('option-row')}[data-option="variance.alerts.percent"]`;
  // The options are the shared grid: the cell is selected, the value typed, Enter keeps it.
  await page.click(`${option} td[data-column="current"]`);
  await page.keyboard.type('15');
  await page.keyboard.press('Enter');
  await page.waitForSelector(`${option}[data-changed="true"]`);
  await page.click(`${option} ${testId('option-restore')}`);
  await page.waitForSelector(`${option}[data-changed="false"]`);
  await context.close();

  // ───────────── Generic pack: the short onboarding and its widget on the dashboard ─────────────
  context = await open('fr-FR');
  step = 'generic: the onboarding of the pack';
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('guide-chip'));
  await page.click(testId('guide-chip'));
  await expectText(testId('guide-window'), 'Mise en route');
  await expectText(testId('guide-title'), 'Préparons votre premier projet');
  await next('Étape 1 — Les personnes');
  await page.click(testId('guide-skip'));
  await expectText(testId('guide-title'), 'Étape 2 — Le projet');
  await page.click(testId('guide-action-add'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('guide-done'));
  await page.click(testId('guide-close'));
  await page.waitForSelector(testId('guide-window'), { state: 'detached' });

  step = 'generic: the progress of the setup on the dashboard';
  await go('#/dashboard');
  await page.waitForSelector(testId('guide-widget'));
  await expectText(testId('guide-widget'), 'Projet');
  await expectText(testId('guide-widget'), 'mis de côté');
  await page.click(testId('guide-widget-open'));
  await page.waitForSelector(testId('guide-window'));
  await page.click(testId('guide-close'));

  step = 'generic: the referentials of the pack';
  await go('#/referentials');
  await page.waitForSelector(testId('referentials-page'));
  await page.waitForSelector(testId('ref-nav-person'));

  step = 'generic: CONFIGURATION-GAPS a value list is created in Configuration > Lists, takes a value, is undone with Ctrl+Z';
  await go('#/configuration/lists');
  await page.waitForSelector(testId('config-lists'));
  await page.fill(testId('list-create-name'), 'Niveau de risque');
  await page.click(testId('list-create'));
  await page.waitForSelector(`${testId('list-values')}[data-list="CL_NIVEAU_DE_RISQUE"]`);
  await page.waitForSelector(testId('list-custom'));
  await page.fill(testId('list-new'), 'Faible');
  await page.click(testId('list-add'));
  await page.waitForSelector(`${testId('list-value')}[data-value="Faible"]`);
  await page.click(testId('list-remove'));
  await page.waitForSelector(`${testId('list-values')}[data-list="CL_NIVEAU_DE_RISQUE"]`, { state: 'detached' });
  await page.click(testId('undo'));
  await go('#/configuration/lists/CL_NIVEAU_DE_RISQUE');
  await page.waitForSelector(`${testId('list-value')}[data-value="Faible"]`);
  await context.close();

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-config: ok (tracker: Getting Started from the shell, source, project, parts pasted, PN Levels, Ready, referentials, code from name, verify configuration, default stages restored, export, option changed and put back; generic: onboarding, dashboard widget, referentials).');
} catch (error) {
  console.error(`smoke-config: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
