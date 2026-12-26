// End-to-end smoke test of "maximum configuration" (architecture § 8 bis D)
// on the generic pack: an entity is created under the projects and gets its
// tab, a view of a registered kind is created, moved, removed and restored,
// the workflow of a status list refuses a forbidden step in a grid, the
// structured editor of the options refuses a value out of bounds in words and
// moves the items of a list — each gesture undone with Ctrl+Z.
// Run after a build: npm run build && node tools/smoke-design.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-design: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');
const testId = (id) => `[data-testid="${id}"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'fr-FR' });
const page = await context.newPage();
page.setDefaultTimeout(10_000);
page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
page.on('request', (request) => {
  const target = request.url();
  if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
});
const textOf = async (selector) => (await page.innerText(selector)).replace(/\s+/g, ' ').trim();
const expectText = async (selector, text) => {
  await page.waitForFunction(([at, wanted]) => [...document.querySelectorAll(at)].some((node) => (node.textContent ?? '').replace(/\s+/g, ' ').includes(wanted)), [selector, text]).catch(async () => {
    throw new Error(`expected "${text}" in ${selector}, found "${await textOf(selector).catch(() => '(nothing)')}"`);
  });
};
const go = async (hash) => { await page.evaluate((to) => { location.hash = to; }, hash); };
const choose = async (holder, label) => {
  await page.click(`${testId(holder)} .select__button, ${testId(holder)} button`);
  await page.getByRole('option', { name: label, exact: true }).first().click();
};
const typeCell = async (cell, text) => {
  await page.click(cell);
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
};

try {
  await page.goto(url);
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('guide-chip'));

  step = 'an entity is created under the projects: its row, its tab on the shared grid, its fields; Ctrl+Z takes it back';
  await go('#/configuration/entities');
  await page.waitForSelector(testId('config-entities'));
  await page.fill(testId('entity-name'), 'Risque');
  await page.fill(testId('entity-plural'), 'Risques');
  await choose('entity-parent', 'Projet');
  await page.click(testId('entity-add'));
  await page.waitForSelector(`${testId('entity-row')}[data-entity="ce_risque"][data-custom="true"]`);
  // The same name again is refused in words.
  await page.fill(testId('entity-name'), 'risque');
  await page.click(testId('entity-add'));
  await expectText(testId('entity-problem'), 'Une entité nommée « risque » existe déjà.');
  await page.fill(testId('entity-name'), '');
  await go('#/configuration/views');
  await page.waitForSelector(`${testId('view-row')}[data-view="cv_ce_risque"][data-kind="grid"]`);
  await go('#/configuration/fields/ce_risque');
  await expectText(testId('configuration-page'), 'Risque');
  await go('#/configuration/entities');
  await page.waitForSelector(`${testId('entity-row')}[data-entity="ce_risque"]`);
  await page.click(testId('undo'));
  await page.waitForSelector(`${testId('entity-row')}[data-entity="ce_risque"]`, { state: 'detached' });
  await page.click(testId('redo'));
  await page.waitForSelector(`${testId('entity-row')}[data-entity="ce_risque"]`);

  step = 'a view of a registered kind is created as a project tab, moved up, removed; a delivered view removed comes back';
  await go('#/configuration/views');
  await page.waitForSelector(testId('config-views'));
  await page.fill(testId('view-name'), 'Registre des risques');
  await choose('view-kind', 'grid');
  await choose('view-entity', 'Risques');
  await page.click(testId('view-add'));
  const added = `${testId('view-row')}[data-view="cv_registre_des_risques"]`;
  await page.waitForSelector(`${added}[data-kind="grid"]`);
  const rank = () => page.$$eval(testId('view-row'), (rows) => rows.map((row) => row.getAttribute('data-view')));
  const before = (await rank()).indexOf('cv_registre_des_risques');
  await page.click(`${added} ${testId('view-up')}`);
  await page.waitForFunction(([wanted]) => [...document.querySelectorAll('[data-testid="view-row"]')].map((row) => row.getAttribute('data-view')).indexOf('cv_registre_des_risques') === wanted, [before - 1]);
  // An option of the view: a typed value.
  await page.click(`${added} ${testId('view-options')}`);
  await page.waitForSelector(`${testId('view-option-editor')}[data-view="cv_registre_des_risques"]`);
  await page.fill(testId('view-option-key'), 'compact');
  await page.selectOption(testId('view-option-kind'), 'bool');
  await page.click(testId('view-option-add'));
  await page.waitForSelector(`${testId('view-option')}[data-option="compact"]`);
  await page.click(`${added} ${testId('view-remove')}`);
  await page.waitForSelector(added, { state: 'detached' });
  await page.click(`${testId('view-row')}[data-view="phases"] ${testId('view-remove')}`);
  await page.waitForSelector(`${testId('view-row')}[data-view="phases"]`, { state: 'detached' });
  await expectText(testId('views-removed'), 'Phases');
  await page.click(testId('view-bring-back'));
  await page.waitForSelector(`${testId('view-row')}[data-view="phases"]`);

  step = 'the workflow of a list: a value made final in Configuration > Lists; undone with Ctrl+Z';
  await go('#/configuration/lists/PROJECT_STATUS');
  await page.waitForSelector(`${testId('list-workflow')}[data-list="PROJECT_STATUS"]`);
  const done = `${testId('workflow-row')}[data-value="DONE"]`;
  await page.waitForSelector(`${done}[data-next="*"]`);
  await typeCell(`${done} td[data-column="next"]`, 'ACTIVE');
  await page.waitForSelector(`${done}[data-next="ACTIVE"]`);
  // A name that is not a value of the list is refused in the cell.
  await typeCell(`${done} td[data-column="next"]`, 'FANTOME');
  await expectText('body', 'n’est pas une valeur de la liste');
  await page.keyboard.press('Escape');
  await page.click(`${done} ${testId('workflow-edit')}`);
  await page.waitForSelector(testId('workflow-dialog'));
  await page.uncheck(`${testId('workflow-next')}[data-value="ACTIVE"]`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(`${done}[data-next=""]`);
  await expectText(done, 'Final');
  await page.click(testId('undo'));
  await page.waitForSelector(`${done}[data-next="ACTIVE"]`);
  await page.click(testId('undo'));
  await page.waitForSelector(`${done}[data-next="*"]`);

  step = 'the structured editor of the options: a declared name and help, a value out of bounds refused in words, an item of a list moved and put back';
  await go('#/configuration/options/variance');
  await page.waitForSelector(testId('config-options'));
  const percent = `${testId('option-row')}[data-option="variance.alerts.percent"]`;
  await expectText(percent, 'Seuil d’alerte (%)');
  await typeCell(`${percent} td[data-column="current"]`, '150');
  await expectText('body', 'est au-dessus de 100, la plus grande valeur permise');
  await page.keyboard.press('Escape');
  await page.waitForSelector(`${percent}[data-changed="false"]`);
  await typeCell(`${percent} td[data-column="current"]`, '25');
  await page.waitForSelector(`${percent}[data-changed="true"]`);
  await page.click(`${percent} ${testId('option-restore')}`);
  await page.waitForSelector(`${percent}[data-changed="false"]`);
  await go('#/configuration/options/planning');
  const second = `${testId('option-item')}[data-option="planning.modes.1"]`;
  await page.waitForSelector(second);
  const modeAt = (index) => page.$eval(`${testId('option-row')}[data-option="planning.modes.${index}"] td[data-column="current"]`, (cell) => (cell.textContent ?? '').trim());
  const first = await modeAt(0);
  await page.click(`${second} ${testId('option-item-up')}`);
  await page.waitForFunction(([wanted]) => (document.querySelector('[data-testid="option-row"][data-option="planning.modes.1"] td[data-column="current"]')?.textContent ?? '').trim() === wanted, [first]);
  await page.click(testId('undo'));
  await page.waitForFunction(([wanted]) => (document.querySelector('[data-testid="option-row"][data-option="planning.modes.0"] td[data-column="current"]')?.textContent ?? '').trim() === wanted, [first]);

  step = 'the labels of the pack follow the language of the user: the French pack is read in English, a name given by the workspace stays';
  await go('#/configuration/entities');
  await expectText(`${testId('entity-row')}[data-entity="workItem"]`, 'Tâche');
  await go('#/preferences');
  await page.click(`${testId('setting-ui.language')} .select__button`);
  await page.click('[role="option"][data-value="en"]');
  await page.waitForFunction(() => (document.querySelector('.page__title')?.textContent ?? '').trim() === 'Preferences');
  await go('#/configuration/entities');
  await expectText(`${testId('entity-row')}[data-entity="workItem"]`, 'Task');
  await expectText(`${testId('entity-row')}[data-entity="workItem"]`, 'Tasks');
  await expectText(`${testId('entity-row')}[data-entity="ce_risque"]`, 'Risque');
  await go('#/configuration/lists/PROJECT_STATUS');
  await expectText(`${testId('list-value')}[data-value="DRAFT"]`, 'Draft');
  await expectText(testId('list-workflow'), 'Any value');
  const french = await page.evaluate(() => (document.body.innerText.match(/[^\n]*(Tâche|Projets|Réglages|Statuts de)[^\n]*/g) ?? []).slice(0, 5));
  if (french.length > 0) throw new Error(`French words are left on a screen read in English: ${french.join(' | ')}`);

  step = 'everything personal travels with its profile: a profile is duplicated (Ctrl+Z takes the copy back), every preference goes back to its default';
  await go('#/preferences/profile');
  await page.waitForSelector(testId('prefs-profile'));
  const profileRows = () => page.locator(testId('profile-row')).count();
  const profilesBefore = await profileRows();
  await page.click(`${testId('profile-row')}[data-current="true"] ${testId('profile-duplicate')}`);
  await page.waitForFunction(([wanted]) => document.querySelectorAll('[data-testid="profile-row"]').length === wanted, [profilesBefore + 1]);
  await expectText(testId('profiles'), '(copy)');
  await page.click(testId('undo'));
  await page.waitForFunction(([wanted]) => document.querySelectorAll('[data-testid="profile-row"]').length === wanted, [profilesBefore]);
  await page.click(testId('profile-reset'));
  await page.click(`${testId('dialog-question')} [data-answer="yes"]`);
  // The language was a preference: back to the default, the pack is read in its own language again.
  await page.waitForFunction(() => (document.querySelector('.page__title')?.textContent ?? '').trim() === 'Préférences');
  await go('#/configuration/entities');
  await expectText(`${testId('entity-row')}[data-entity="workItem"]`, 'Tâche');

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-design: ok (generic, then read in English: entity created under the projects with its tab, undone and redone; view created, moved, given an option, removed, delivered view restored; workflow of a list typed, ticked, undone; options: declared names, bounds refused in words, list item moved and undone; pack read in English with no French left; profile duplicated and undone, preferences reset).');
} catch (error) {
  if (process.env.SMOKE_SHOT) await page.screenshot({ path: process.env.SMOKE_SHOT, fullPage: true }).catch(() => undefined);
  console.error(`smoke-design: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
