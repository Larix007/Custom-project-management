// End-to-end smoke test of the imports, on the generic pack: the wizard reads
// a pasted table under the "tasks" profile, maps its columns, previews every
// line with its outcome and its refusals, writes the import as ONE gesture
// (one undo takes it back) and shows a report that is exported; a workbook
// (.xlsx, headers on its third row) is imported under the "budget entries"
// profile; a profile is added in the editor of the profiles and used. On the
// Tracker pack, the report of WATS is imported from the profile of the pack.
// Run after a build: npm run build && node tools/smoke-import.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-import: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { strToU8, zipSync } = require('fflate');
const testId = (id) => `[data-testid="${id}"]`;

/** A workbook made by hand: two title rows, then the headers, then two entries (texts shared, amounts as numbers). */
function workbook() {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const shared = ['Budget 2027', 'Projet', 'Scénario', 'Catégorie', 'Mois', 'Montant', 'CH1', 'Réel', 'Achats', '2027-01', '2027-02'];
  const s = (ref, index) => `<c r="${ref}" t="s"><v>${index}</v></c>`;
  const rows = `<row r="1">${s('A1', 0)}</row>`
    + `<row r="3">${s('A3', 1)}${s('B3', 2)}${s('C3', 3)}${s('D3', 4)}${s('E3', 5)}</row>`
    + `<row r="4">${s('A4', 6)}${s('B4', 7)}${s('C4', 8)}${s('D4', 9)}<c r="E4"><v>1200.5</v></c></row>`
    + `<row r="5">${s('A5', 6)}${s('B5', 7)}${s('C5', 8)}${s('D5', 10)}<c r="E5"><v>300</v></c></row>`;
  return zipSync({
    '[Content_Types].xml': strToU8(`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`),
    'xl/workbook.xml': strToU8(`${head}<workbook ${ns}><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/sharedStrings.xml': strToU8(`${head}<sst ${ns}>${shared.map((text) => `<si><t>${text}</t></si>`).join('')}</sst>`),
    'xl/worksheets/sheet1.xml': strToU8(`${head}<worksheet ${ns}><sheetData>${rows}</sheetData></worksheet>`),
  });
}

const browser = await chromium.launch();
const problems = [];
const scratch = mkdtempSync(join(tmpdir(), 'jalons-smoke-import-'));
let step = 'start';
let page;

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
const next = async () => { await page.click(testId('import-next')); };
const closeWizard = async () => {
  await page.click(`${testId('import-wizard')} .dialog__footer .btn:first-child`);
  await page.waitForSelector(testId('import-wizard'), { state: 'detached' });
};
const TASKS = 'Projet\tTitre\tStatut\tÉchéance\nCH1\tFondations\tEn cours\t2027-03-01\nCH1\tCharpente\t\t2027-04-15\nZZ9\tFantôme\t\t\n';
const pasteTasks = async () => {
  await command('Importer', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.fill(testId('import-paste'), TASKS);
  await page.click(testId('import-use-paste'));
  await expectText(testId('import-source'), 'En-têtes trouvés à la ligne 1');
  await next();
  await page.waitForSelector(testId('import-mapping'));
  await next();
  await page.waitForSelector(testId('import-lines'));
};

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR', acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  page.on('request', (request) => {
    const target = request.url();
    if (target !== url && !target.startsWith('data:') && !target.startsWith('blob:')) problems.push(`unexpected request: ${target}`);
  });
  await page.goto(url);

  step = 'a project to import into';
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));

  step = 'the wizard: a pasted table, its headers found, its columns mapped';
  await command('Importer', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.fill(testId('import-paste'), TASKS);
  await page.click(testId('import-use-paste'));
  await expectText(testId('import-source'), 'En-têtes trouvés à la ligne 1');
  await expectText(testId('import-source'), '3 ligne(s)');
  await next();
  await page.waitForSelector(testId('import-mapping'));
  if (await page.inputValue(testId('import-map-title')) !== 'Titre') throw new Error('the Titre header is not mapped to the title column');
  if (await page.inputValue(testId('import-map-due')) !== 'Échéance') throw new Error('the Échéance header is not mapped to the due column');
  // A required column unmapped stops the wizard; mapped again, it goes on.
  await page.selectOption(testId('import-map-title'), '');
  await expectText(testId('import-missing'), 'Titre');
  if (!(await page.isDisabled(`button:has(${testId('import-next')})`))) throw new Error('Next is offered with a required column unmapped');
  await page.selectOption(testId('import-map-title'), 'Titre');
  await next();

  step = 'the preview: every line with its outcome, the refusal with its reason, the counters of the choices';
  await page.waitForSelector(testId('import-lines'));
  await expectText(testId('import-rows'), '3 ligne(s) lue(s), 2 retenue(s)');
  await expectText(testId('import-count-create'), 'Crée (2)');
  await expectText(testId('import-count-refused'), 'Refusée (1)');
  await expectText(`${testId('import-lines')} tr[data-status="refused"]`, 'ZZ9');
  await expectText(testId('import-wizard'), 'Créer les nouveaux enregistrements (2)');
  // Nothing checked: nothing to import.
  await page.uncheck(testId('import-choice-create'));
  if (!(await page.isDisabled(`button:has(${testId('import-run')})`))) throw new Error('Import is offered with nothing to write');
  await page.check(testId('import-choice-create'));

  step = 'the import and its report, exported';
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Tâches créées : 2');
  await expectText(testId('import-report'), 'Lignes lues : 3');
  await expectText(testId('import-status'), '1 erreur(s)');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(testId('import-export'))]);
  if (!/^import-tasks-\d{4}-\d{2}-\d{2}\.txt$/.test(download.suggestedFilename())) throw new Error(`unexpected report file name: ${download.suggestedFilename()}`);
  await page.click(testId('import-close'));
  await page.waitForSelector(testId('import-wizard'), { state: 'detached' });

  step = 'the same table again: the tasks exist, nothing to do';
  await pasteTasks();
  await expectText(testId('import-count-create'), 'Crée (0)');
  await expectText(testId('import-count-same'), 'Rien à faire (2)');
  await closeWizard();

  step = 'one undo takes the whole import back';
  await page.keyboard.press('Control+Z');
  await pasteTasks();
  await expectText(testId('import-count-create'), 'Crée (2)');
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Tâches créées : 2');
  await page.click(testId('import-close'));
  await page.waitForSelector(testId('import-wizard'), { state: 'detached' });

  step = 'a workbook under the budget entries profile: headers on its third row';
  const book = join(scratch, 'budget.xlsx');
  writeFileSync(book, workbook());
  await command('Importer', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.selectOption(testId('import-profile'), 'budgetEntries');
  await page.setInputFiles(testId('import-file'), book);
  await expectText(testId('import-source'), 'En-têtes trouvés à la ligne 3 de « Budget »');
  await next();
  await page.waitForSelector(testId('import-mapping'));
  await next();
  await expectText(testId('import-count-create'), 'Crée (2)');
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Écritures créées : 2');
  await expectText(testId('import-status'), 'Import réussi.');
  await page.click(testId('import-close'));
  await page.waitForSelector(testId('import-wizard'), { state: 'detached' });

  step = 'the editor of the profiles: a profile added in the application, then used';
  await command('Profils d', 'imports.profiles');
  await page.waitForSelector(testId('import-profiles'));
  await expectText(testId('import-profile-list'), 'Importer des tâches');
  await page.click(testId('import-profile-new'));
  await page.fill(testId('import-profile-id'), 'people');
  await page.fill(testId('import-profile-label'), 'Importer des personnes');
  await page.selectOption(testId('import-profile-entity'), 'person');
  await page.click(testId('import-col-add'));
  await page.fill(testId('import-col-label-0'), 'Nom');
  await page.selectOption(testId('import-col-field-0'), 'name');
  await page.check(testId('import-col-key-0'));
  await page.click(testId('import-col-add'));
  await page.fill(testId('import-col-label-1'), 'Courriel');
  await page.selectOption(testId('import-col-field-1'), 'email');
  await page.click(testId('import-profile-save'));
  await expectText(testId('import-profile-list'), 'Importer des personnes');
  await page.click(`${testId('import-profiles')} .dialog__footer .btn:first-child`);
  await page.waitForSelector(testId('import-profiles'), { state: 'detached' });
  await command('Importer', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.selectOption(testId('import-profile'), 'people');
  await page.fill(testId('import-paste'), 'Nom;Courriel\nAna Diaz;ana@example.org\n');
  await page.click(testId('import-use-paste'));
  await next();
  await page.waitForSelector(testId('import-mapping'));
  await next();
  await expectText(testId('import-count-create'), 'Crée (1)');
  await page.click(testId('import-run'));
  await expectText(testId('import-status'), 'Import réussi.');
  await page.click(testId('import-close'));
  await context.close();

  // ───────────── Tracker pack: the report of WATS, from the profile the pack declares ─────────────
  step = 'tracker: From WATS creates a project, its part, its supplier and its PN Level; the report speaks as the Tracker does';
  const second = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'en-US' });
  page = await second.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  const WATS = ['Instance number\tProject Name\tPart Number\tDescription\tIncumbent Vendor Name\tIncumbent Vendor Code\tFuture Supplier name\tFuture vendor code\tDecision\tBusiness Unit',
    'P-900\tSmoke project\tA-900\tBracket\tAlpha\t0100\tBeta\t0200\tCRAM\tOps', 'P-900\tSmoke project\tA-901\t\t\t\t\t\t\t', ''].join('\n');
  await command('Import', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.selectOption(testId('import-profile'), 'wats');
  await page.fill(testId('import-paste'), WATS);
  await page.click(testId('import-use-paste'));
  await next();
  await page.waitForSelector(testId('import-mapping'));
  await next();
  await expectText(testId('import-count-create'), '(1)');
  await expectText(testId('import-count-refused'), '(1)');
  await expectText(`${testId('import-lines')} tr[data-status="refused"]`, "Invalid part 'A-901': - Part Description is required.");
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Projects created: 1 -- existing completed: 0, unchanged: 0');
  await expectText(testId('import-report'), 'Suppliers created: 2 -- existing updated: 0');
  await expectText(testId('import-report'), 'PN Levels created: 1 -- existing completed: 0, unchanged: 0');
  await expectText(testId('import-status'), 'Import completed with rejections: 1 error(s), 0 value(s) refused.');
  await page.click(testId('import-close'));
  await page.waitForSelector(testId('import-wizard'), { state: 'detached' });
  await expectText(testId('projects-page'), 'Smoke project');
  await second.close();

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-import: ok (pasted table mapped and previewed line by line, refusal with its reason, one gesture undone, report exported; workbook with headers on row 3; a profile added in the editor and used; tracker: From WATS with its report)');
} catch (error) {
  console.error(`smoke-import: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
  await browser.close();
}
