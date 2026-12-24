// End-to-end journey, as one user would live it, on the Tracker pack then on
// the generic pack. Tracker: a fresh workspace; Getting Started followed to its
// end (the report of WATS read from a workbook, previewed, imported, undone and
// redone; templates applied; dates calculated); the referentials edited (where
// used, replace everywhere, undone); a file attached to a document; the project
// closed, archived to its own file, gone, imported back, deleted, refused while
// deleted, restored; the installation verified; the whole workspace exported
// with its files, erased, and read back at the first-run screen.
// Generic: the short equivalent (onboarding, a person, tasks imported and
// undone, a file attached, the project archived and imported back, verified,
// exported and read back).
// Run after a build: npm run build && node tools/smoke-journey.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails;
// SMOKE_SHOTS=<folder> keeps one of every station, in light, dark and narrow.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke-journey: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { strToU8, unzipSync, zipSync } = require('fflate');
const testId = (id) => `[data-testid="${id}"]`;
const shotsDir = process.env.SMOKE_SHOTS ? resolve(process.env.SMOKE_SHOTS) : '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

/** A workbook as WATS exports it: a title above the headers, texts typed in the cells. */
function workbook(sheet, rows) {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const cell = (value, c, r) => (value === '' ? '' : `<c r="${String.fromCharCode(65 + c)}${r + 1}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`);
  const body = rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, c, r)).join('')}</row>`).join('');
  return zipSync({
    '[Content_Types].xml': strToU8(`${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`),
    'xl/workbook.xml': strToU8(`${head}<workbook ${ns}><sheets><sheet name="${sheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(`${head}<worksheet ${ns}><sheetData>${body}</sheetData></worksheet>`),
  });
}
const WATS = [
  ['WATS export'],
  ['Instance number', 'Project Name', 'Part Number', 'Description', 'Incumbent Vendor Name', 'Incumbent Vendor Code', 'Future Supplier name', 'Future vendor code', 'Decision', 'Business Unit'],
  ['P-900', 'Journey project', 'A-900', 'Bracket', 'Alpha Castings', '0100', 'Beta Forge', '0200', 'CRAM', 'Ops'],
  ['P-900', 'Journey project', 'A-901', 'Housing', 'Alpha Castings', '0100', 'Beta Forge', '0200', 'CR', 'Ops'],
  ['P-900', 'Journey project', 'A-902', '', '', '', '', '', '', ''],
];

const browser = await chromium.launch();
const problems = [];
const scratch = mkdtempSync(join(tmpdir(), 'jalons-smoke-journey-'));
let step = 'start';
let page;
let pack = '';
let shotCount = 0;

async function open(locale) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale, acceptDownloads: true });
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
    throw new Error(`expected "${text}" in ${selector}, found "${(await textOf(selector).catch(() => '(nothing)')).slice(0, 600)}"`);
  });
};
const expectNoText = async (selector, text) => {
  await page.waitForFunction(([at, unwanted]) => ![...document.querySelectorAll(at)].some((node) => (node.textContent ?? '').includes(unwanted)), [selector, text]).catch(() => {
    throw new Error(`"${text}" still shows in ${selector}`);
  });
};
const gone = (selector) => page.waitForSelector(selector, { state: 'detached' });
const go = (hash) => page.evaluate((to) => { location.hash = to; }, hash);
const saved = () => page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
const command = async (typed, id) => {
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.keyboard.type(typed);
  await page.click(`[data-palette-id="command:${id}"]`);
};
const choose = async (field, label) => {
  await page.click(`#${field}`);
  await page.click(`[role="option"]:has-text("${label}")`);
};
const pick = async (trigger, picked) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger()]);
  await chooser.setFiles(picked);
};
/** Answers the dialog in front (a message, a report or a question) once it says what is expected. */
const answer = async (wanted, reply = 'ok') => {
  const front = `${testId('dialog-message')}, ${testId('dialog-report')}, ${testId('dialog-question')}`;
  await page.waitForSelector(front);
  if (wanted) {
    await page.waitForFunction(([at, text]) => [...document.querySelectorAll(at)].some((node) => `${node.textContent ?? ''} ${[...node.querySelectorAll('textarea')].map((box) => box.value).join(' ')}`.replace(/\s+/g, ' ').includes(text)), [front, wanted]).catch(async () => {
      throw new Error(`the dialog does not say "${wanted}": ${(await textOf(front)).slice(0, 500)}`);
    });
  }
  await page.click(`:is(${front}) [data-answer="${reply}"]`);
  await page.waitForFunction((at) => document.querySelector(at) === null, `:is(${front}) [data-answer="${reply}"]:not([data-gone])`).catch(() => undefined);
};
/** The notes leave: the next gesture is not read against the words of the last one. */
const dismissNotes = () => page.waitForFunction((at) => document.querySelector(at) === null, testId('toast'), { timeout: 20_000 });
const openRow = async (within, text) => {
  const row = page.locator(`${within} tbody tr[data-row-id]`).filter({ hasText: text }).first();
  await row.hover();
  await row.locator(testId('row-open')).click();
};
const selectRow = async (within, text) => {
  await page.locator(`${within} tbody tr[data-row-id]`).filter({ hasText: text }).first().locator('input[type="checkbox"]').check();
};
/** With SMOKE_SHOTS: the station in light and dark at full width, then in light at the width of a phone. */
const station = async (name) => {
  if (!shotsDir) return;
  shotCount += 1;
  const base = join(shotsDir, `${pack}-${String(shotCount).padStart(2, '0')}-${name}`);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme ?? '');
  await page.screenshot({ path: `${base}-light.png` });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.screenshot({ path: `${base}-dark.png` });
  await page.evaluate((was) => { if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme; }, theme);
  await page.setViewportSize({ width: 420, height: 800 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${base}-narrow.png` });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(150);
};
const next = async (title) => { await page.click(testId('guide-next')); await expectText(testId('guide-title'), title); };

try {
  // ═════════════ Tracker pack ═════════════
  pack = 'tracker';
  let context = await open('en-US');

  step = 'tracker: a fresh workspace opens on Getting Started';
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('guide-chip'));
  await page.click(testId('guide-chip'));
  await expectText(testId('guide-title'), "Let's set up your first project");
  await station('guide-welcome');
  await next('Do you have a WATS report for your project?');
  await page.click(testId('guide-choice-WATS'));
  await page.waitForFunction((id) => document.querySelector(id)?.checked === true, testId('guide-choice-WATS'));
  await next('Get your WATS report, then import it');

  step = 'tracker: the report of WATS, read from a workbook whose headers are on the second row, previewed row by row';
  const report = join(scratch, 'wats.xlsx');
  writeFileSync(report, workbook('WATS', WATS));
  await page.click(testId('guide-action-importWats'));
  await page.waitForSelector(testId('import-wizard'));
  if (await page.inputValue(testId('import-profile')) !== 'wats') throw new Error('the guide does not open the import on the From WATS profile');
  // The note of the last gesture is still showing: at the width of a phone too, it leaves the buttons of the window alone.
  await page.waitForSelector(testId('toast'));
  await page.setViewportSize({ width: 420, height: 800 });
  const hidden = await page.evaluate(([buttons, note]) => [...document.querySelectorAll(buttons)].some((button) => {
    const a = button.getBoundingClientRect();
    return [...document.querySelectorAll(note)].some((node) => {
      const b = node.getBoundingClientRect();
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    });
  }), [`${testId('import-wizard')} .dialog__footer .btn`, testId('toast')]);
  await page.setViewportSize({ width: 1440, height: 900 });
  if (hidden) throw new Error('a note covers the buttons of the import window at the width of a phone');
  await page.setInputFiles(testId('import-file'), report);
  await expectText(testId('import-source'), 'Headers found on row 2 of "WATS". 3 row(s) under the headers.');
  await page.click(testId('import-next'));
  await page.waitForSelector(testId('import-mapping'));
  await station('import-columns');
  await page.click(testId('import-next'));
  await page.waitForSelector(testId('import-lines'));
  await expectText(testId('import-rows'), '3 row(s) read, 2 eligible');
  await expectText(testId('import-count-create'), '(2)');
  await expectText(testId('import-count-refused'), '(1)');
  await expectText(`${testId('import-lines')} tr[data-status="refused"]`, "Invalid part 'A-902': - Part Description is required.");
  await expectText(testId('import-preview-report'), 'PN Levels created: 2 -- existing completed: 0, unchanged: 0');
  await station('import-preview');

  step = 'tracker: the import writes one gesture; its report names the refusal; the guide goes on';
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Projects created: 1 -- existing completed: 0, unchanged: 0');
  await expectText(testId('import-report'), 'Suppliers created: 2 -- existing updated: 0');
  await expectText(testId('import-report'), 'Parts created: 2 -- existing updated: 0');
  await expectText(testId('import-report'), "wats.xlsx / WATS / row 5: Invalid part 'A-902'");
  await expectText(testId('import-status'), 'Import completed with rejections: 1 error(s), 0 value(s) refused.');
  await station('import-report');
  await page.click(testId('import-close'));
  await gone(testId('import-wizard'));
  if ((await textOf(testId('guide-next'))) !== 'Next: Projects >') throw new Error(`after the import, the WATS page offers "${await textOf(testId('guide-next'))}"`);

  step = 'tracker: a note at the bottom of the window never covers the buttons of the guide';
  await page.waitForSelector(testId('toast'));
  const covered = await page.evaluate(([button, note]) => {
    const a = document.querySelector(button).getBoundingClientRect();
    return [...document.querySelectorAll(note)].some((node) => {
      const b = node.getBoundingClientRect();
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    });
  }, [testId('guide-next'), testId('toast')]);
  if (covered) throw new Error('a note covers the Next button of the guide');
  await next('Step 1 — Projects');
  await page.waitForSelector(testId('guide-done'));
  await expectText(testId('guide-records'), 'P-900');

  step = 'tracker: one undo takes the whole import back, one redo brings it again';
  await page.keyboard.press('Control+z');
  await expectText(testId('guide-empty'), 'No project yet: click Add project...');
  await page.keyboard.press('Control+y');
  await expectText(testId('guide-records'), 'Journey project');
  await page.waitForSelector(testId('guide-done'));

  step = 'tracker: Parts and PN Levels are done; a PN Level shows the numbers of its project and of its part';
  await next('Step 2 — Parts');
  await expectText(testId('guide-records'), 'A-901');
  await next('Step 3 — PN Levels');
  await page.waitForSelector(testId('guide-done'));
  await expectText(`${testId('guide-records')} tbody tr[data-row-id]`, 'P-900');
  await expectText(`${testId('guide-records')} tbody tr[data-row-id]`, 'A-900');
  await station('guide-levels');
  await next('Step 4 — Suppliers (optional)');
  await page.waitForSelector(testId('guide-done'));
  await expectText(testId('guide-records'), 'Beta Forge');

  step = 'tracker: Templates - what the project will receive, then its activities created';
  await next('Step 5 — Templates and activities');
  await page.click(testId('guide-action-templates'));
  await page.waitForSelector(testId('templates-guide'));
  await expectText(testId('guide-preview'), 'A-900 · CRAM: 10 activities');
  if (!(await page.locator(testId('guide-create-all')).getAttribute('aria-disabled'))) throw new Error('"Create for all" is offered with one project');
  await station('guide-templates');
  await page.click(testId('guide-create'));
  await answer('', 'ok');
  await expectText(testId('guide-table'), '47 created');
  await page.click(`${testId('templates-guide')} .dialog__footer .btn:last-child`);
  await gone(testId('templates-guide'));
  await page.waitForSelector(testId('guide-done'));

  step = 'tracker: the ECE estimate is set aside; a start date dates every activity';
  await next('Step 6 — ECE estimate (optional)');
  await page.click(testId('guide-skip'));
  await expectText(testId('guide-title'), 'Step 7 — Dates and lead times');
  await page.click(testId('guide-action-dates'));
  await page.waitForSelector(testId('guide-dates'));
  await expectText(testId('guide-dates-summary'), 'Open activities: 47, none dated. Start date: not set.');
  await page.fill('#guide-start', '2027-01-04');
  await page.click(testId('guide-start-run'));
  await expectText(testId('guide-dates-summary'), 'Open activities: 47, all dated.');
  await station('guide-dates');
  await page.click(`${testId('guide-dates')} .dialog__footer .btn:last-child`);
  await gone(testId('guide-dates'));

  step = 'tracker: the Ready page sums up and says what is left';
  await next('Your Schedule is ready');
  await expectText(testId('guide-summary'), 'Your tracker holds 1 project(s), 2 PN Level(s) and 47 activity(ies): 47 dated, 0 Missing.');
  await expectText(testId('guide-remaining'), '1 project(s) have no ECE estimate yet (optional)');
  await expectNoText(testId('guide-remaining'), 'have no supplier yet');
  await station('guide-ready');
  // Set_GuideDates.AddReadyStep: the text under the summary, and the two Schedules it leads to.
  await expectText(testId('guide-summary'), 'Everything is in the Schedule. From here you work there: update a status, enter a date, add a comment.');
  await expectText(testId('guide-action-openSchedule'), 'Open Project Schedule');
  await expectText(testId('guide-action-openLevelSchedule'), 'Open PN Level Schedule');
  await page.click(testId('guide-action-openLevelSchedule'));
  await gone(testId('guide-window'));
  await page.waitForFunction(() => location.hash.includes('pnSchedule'));
  await page.waitForSelector('.grid');

  step = 'tracker: referentials - a supplier added, "Where used" names the records of the one in use';
  await go('#/referentials/supplier');
  await page.waitForSelector(testId('referentials-page'));
  await page.click(`${testId('referential-list')} ${testId('records-add')}`);
  await page.fill('#form-supplier-number', '0300');
  await page.fill('#form-supplier-name', 'Gamma Works');
  await page.click(testId('form-submit'));
  await gone(testId('drawer'));
  await expectText(testId('referential-list'), 'Gamma Works');
  if (!(await page.locator(testId('ref-usage')).getAttribute('aria-disabled'))) throw new Error('"Where used" is offered without a line selected');
  await selectRow(testId('referential-list'), 'Alpha Castings');
  await page.waitForFunction((id) => document.querySelector(id)?.getAttribute('aria-disabled') !== 'true', testId('ref-usage'));
  await page.click(testId('ref-usage'));
  await page.waitForSelector(testId('usage-dialog'));
  await expectText(testId('usage-table'), 'Sourcing');
  await station('referential-usage');
  await page.keyboard.press('Escape');
  await gone(testId('usage-dialog'));

  step = 'tracker: "Replace everywhere" moves the uses to another supplier and deactivates the first, in one gesture undone at once';
  await page.click(testId('ref-merge'));
  await page.waitForSelector(testId('merge-dialog'));
  await expectText(testId('merge-dialog'), 'Every record that uses Alpha Castings (2 today)');
  await choose('merge-target', 'Gamma Works');
  await page.click(testId('merge-run'));
  await gone(testId('merge-dialog'));
  const alpha = page.locator(`${testId('referential-list')} tbody tr[data-row-id]`).filter({ hasText: 'Alpha Castings' });
  await page.waitForFunction((id) => [...document.querySelectorAll(`${id} tbody tr[data-row-id]`)].some((row) => row.textContent.includes('Alpha Castings') && row.textContent.includes('Inactive')), testId('referential-list'));
  await go('#/settings/records/transition');
  await expectText(`${testId('grid-transition')} tbody tr[data-row-id]`, 'Gamma Works');
  await page.keyboard.press('Control+z');
  await expectText(`${testId('grid-transition')} tbody tr[data-row-id]`, 'Alpha Castings');
  await expectNoText(`${testId('grid-transition')} tbody`, 'Gamma Works');
  await go('#/referentials/supplier');
  await page.waitForSelector(testId('referentials-page'));
  if (!(await alpha.innerText()).includes('Active') || (await alpha.innerText()).includes('Inactive')) throw new Error('the supplier replaced is not active again after Undo');
  await page.click(testId('ref-check'));
  await page.waitForSelector(testId('checks-dialog'));
  await expectText(testId('checks-summary'), 'Nothing to report');
  await page.keyboard.press('Escape');
  await gone(testId('checks-dialog'));

  step = 'tracker: a document of the project, a file attached to it';
  await go('#/projects');
  await page.waitForSelector(testId('projects-page'));
  await openRow(testId('projects-page'), 'Journey project');
  await page.waitForSelector(testId('project-page'));
  const projectHash = (await page.evaluate(() => location.hash)).split('/').slice(0, 3).join('/');
  await go(`${projectHash}/documents`);
  await page.waitForSelector(testId('view-documents'));
  await page.click(testId('documents-new'));
  await page.waitForSelector(testId('form-externalRef'));
  await choose('form-externalRef-type', 'Export Review Form');
  await page.fill('#form-externalRef-number', 'ERF-1');
  await page.click(testId('form-submit'));
  await gone(testId('form-externalRef'));
  const docCell = `${testId('grid-externalRef')} tbody td[data-r="0"][data-column="documents.doc"]`;
  const PANEL = testId('documents-panel');
  await page.dblclick(docCell);
  await page.waitForSelector(testId('drawer'));
  await page.click(`${testId('drawer')} [data-tab="panel:documents.file"]`);
  await page.waitForSelector(`${PANEL}[data-state="none"]`);
  await pick(() => page.click(testId('documents-attach')), { name: 'form.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('the attached file') });
  await page.waitForSelector(`${PANEL}[data-state="present"]`);
  await expectText(testId('documents-path'), 'P-900\\ERF\\form.docx');
  await station('document-file');
  await page.click(testId('drawer-close'));
  await gone(testId('drawer'));
  await expectText(docCell, 'Yes');

  step = 'tracker: the project closed, archived to its own file with the file of its document, and gone';
  await go(projectHash);
  await page.waitForSelector(testId('project-page'));
  await page.click(testId('project-edit'));
  await page.waitForSelector(testId('form-project'));
  await choose('form-project-status', 'COMPLETED');
  await page.click(testId('form-submit'));
  await saved();
  await page.click(testId('drawer-close'));
  await gone(testId('drawer'));
  await go('#/settings/records/project');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=P-900`);
  await command('Archive Projects', 'archive.archive');
  await page.waitForSelector(testId('archive-choose'));
  await expectText(testId('archive-choose'), 'A project that is closed or deleted can leave the tracker');
  await expectText(testId('archive-candidate'), 'P-900 - Journey project (COMPLETED)');
  await page.click(`${testId('archive-candidate')} input`);
  await expectText(testId('archive-selected'), '1 project selected');
  await station('archive-choose');
  await page.click(testId('archive-go'));
  await page.waitForSelector(testId('dialog-question'));
  const [archive] = await Promise.all([page.waitForEvent('download'), page.click(`${testId('dialog-question')} [data-answer="yes"]`)]);
  if (!/^P-900-\d{4}-\d{2}-\d{2}\.zip$/.test(archive.suggestedFilename())) throw new Error(`the archive with its file was named ${archive.suggestedFilename()}`);
  const archivePath = join(scratch, archive.suggestedFilename());
  await archive.saveAs(archivePath);
  const packed = unzipSync(new Uint8Array(readFileSync(archivePath)));
  const names = Object.keys(packed);
  const carried = names.find((name) => name.endsWith('form.docx'));
  if (!carried || Buffer.from(packed[carried]).toString('utf8') !== 'the attached file') throw new Error(`the archive does not carry the file of the document: ${names.join(', ')}`);
  const sheet = names.find((name) => name.endsWith('.json'));
  const written = sheet ? JSON.parse(Buffer.from(packed[sheet]).toString('utf8')) : {};
  if (written.format !== 'tracker-project-archive' || written.projectNumber !== 'P-900') throw new Error(`the archive is not the one of the project: ${names.join(', ')}`);
  await answer('1 project(s) archived');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`, { state: 'detached' });
  await go('#/settings/records/activity');
  await page.waitForSelector(testId('grid-activity')).catch(() => undefined);
  if (await page.locator(`${testId('grid-activity')} tbody tr[data-row-id]`).count()) throw new Error('activities of the archived project are still in the tracker');

  step = 'tracker: Import Archive says what comes back; the project is here again with its activities, its document and its file';
  await pick(() => command('Import Archive', 'archive.import'), archivePath);
  await page.waitForSelector(testId('archive-preview'));
  await expectText(testId('archive-question'), 'Import the project P-900 - Journey project');
  await expectText(testId('archive-preview'), 'tb_activities');
  await station('archive-import');
  await page.click(testId('archive-import-go'));
  await answer('The project P-900 - Journey project was imported');
  await go(`${projectHash}/documents`);
  await page.waitForSelector(`${testId('grid-externalRef')} tbody tr[data-row-id] >> text=ERF-1`);
  await expectText(docCell, 'Yes');
  const [handed] = await Promise.all([page.waitForEvent('download'), page.click(`${docCell} ${testId('documents-mark')}`)]);
  if (readFileSync(await handed.path(), 'utf8') !== 'the attached file') throw new Error('the file that came back with the archive is not the one attached');
  await go('#/settings/records/activity');
  await page.waitForSelector(`${testId('grid-activity')} tbody tr[data-row-id]`);

  step = 'tracker: the project deleted is refused by Import Archive, which sends to Restore Deleted; restored, it is whole again';
  await go('#/settings/records/project');
  await selectRow(testId('grid-project'), 'P-900');
  await page.keyboard.press('Control+Delete');
  // Dom_Deleted.DeleteProjectQuestion: what leaves with the project, kind by kind, and where it comes back.
  await answer("Delete the project 'P-900'?", 'yes');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`, { state: 'detached' });
  await pick(() => command('Import Archive', 'archive.import'), archivePath);
  await answer('The project P-900 is already in this tracker, deleted: restore it with Setup > Referentials > Restore Deleted... instead (a project is never imported twice).');
  await go('#/settings/restore');
  await page.waitForSelector(testId('restore-deleted'));
  await expectText(testId('restore-deleted'), 'Project P-900 - Journey project (deleted ');
  await station('restore-deleted');
  // The Restore button of a line shows without hovering it.
  await page.click(`${testId('restore-deleted')} ${testId('restore-row')}`);
  await go('#/settings/records/project');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=P-900`);
  await go('#/settings/records/transition');
  await expectText(`${testId('grid-transition')} tbody tr[data-row-id]`, 'A-901');

  step = 'tracker: Verify Installation finds nothing after all that';
  await dismissNotes();
  await command('Verify', 'maintenance.verify');
  await page.waitForSelector(testId('verify-dialog'));
  await expectText(testId('verify-report'), 'Verification complete. All the expected sheets, tables and columns are in place');
  if ((await page.getAttribute(testId('verify-report'), 'data-problems')) !== '0') throw new Error(`the verification reports problems: ${await textOf(testId('verify-report'))}`);
  await station('verify');
  await page.keyboard.press('Escape');
  await gone(testId('verify-dialog'));

  step = 'tracker: the whole workspace is exported with its files, erased, and read back at the first-run screen';
  await saved();
  const [bundle] = await Promise.all([page.waitForEvent('download'), command('Export', 'workspace.export')]);
  if (!bundle.suggestedFilename().endsWith('.zip')) throw new Error(`the workspace with files was exported as ${bundle.suggestedFilename()}`);
  const bundlePath = join(scratch, bundle.suggestedFilename());
  await bundle.saveAs(bundlePath);
  await dismissNotes();
  await command('New workspace', 'workspace.new');
  await answer('', 'yes');
  await page.waitForSelector(testId('first-run'));
  await pick(() => page.click(testId('first-run-import')), bundlePath);
  await page.waitForSelector(testId('projects-page'));
  await expectText(testId('projects-page'), 'Journey project');
  await go(`${projectHash}/documents`);
  await page.waitForSelector(`${testId('grid-externalRef')} tbody tr[data-row-id] >> text=ERF-1`);
  const [again] = await Promise.all([page.waitForEvent('download'), page.click(`${docCell} ${testId('documents-mark')}`)]);
  if (readFileSync(await again.path(), 'utf8') !== 'the attached file') throw new Error('the file of the document did not come back with the workspace');
  await go('#/settings/records/activity');
  await page.waitForSelector(`${testId('grid-activity')} tbody tr[data-row-id]`);
  await go('#/referentials/supplier');
  await expectText(testId('referential-list'), 'Gamma Works');
  await command('Verify', 'maintenance.verify');
  await page.waitForSelector(testId('verify-dialog'));
  if ((await page.getAttribute(testId('verify-report'), 'data-problems')) !== '0') throw new Error(`the workspace read back has problems: ${await textOf(testId('verify-report'))}`);
  await page.keyboard.press('Escape');
  await saved();
  await context.close();

  // ═════════════ Generic pack: the same life, shorter ═════════════
  pack = 'generic';
  shotCount = 0;
  context = await open('fr-FR');

  step = 'generic: a fresh workspace, the onboarding followed to its end';
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('guide-chip'));
  await page.click(testId('guide-chip'));
  await expectText(testId('guide-title'), 'Préparons votre premier projet');
  await next('Étape 1 — Les personnes');
  await page.click(testId('guide-skip'));
  await expectText(testId('guide-title'), 'Étape 2 — Le projet');
  await page.click(testId('guide-action-add'));
  await page.fill('#form-project-name', 'Chantier');
  await page.fill('#form-project-code', 'CH1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('guide-done'));
  await station('guide-project');
  while (await page.locator(testId('guide-next')).count()) await page.click(testId('guide-next'));
  await page.click(testId('guide-close'));
  await gone(testId('guide-window'));

  step = 'generic: a person added to the referentials';
  await go('#/referentials/person');
  await page.waitForSelector(testId('referentials-page'));
  await page.click(`${testId('referential-list')} ${testId('records-add')}`);
  await page.fill('#form-person-name', 'Ana Diaz');
  await page.click(testId('form-submit'));
  await gone(testId('drawer'));
  await expectText(testId('referential-list'), 'Ana Diaz');
  await station('referentials');

  step = 'generic: tasks imported from a pasted table after the preview, then taken back by one undo';
  await command('Importer', 'imports.open');
  await page.waitForSelector(testId('import-wizard'));
  await page.fill(testId('import-paste'), 'Projet\tTitre\tStatut\tÉchéance\nCH1\tFondations\tEn cours\t2027-03-01\nCH1\tCharpente\t\t2027-04-15\nZZ9\tFantôme\t\t\n');
  await page.click(testId('import-use-paste'));
  await page.click(testId('import-next'));
  await page.waitForSelector(testId('import-mapping'));
  await page.click(testId('import-next'));
  await page.waitForSelector(testId('import-lines'));
  await expectText(testId('import-rows'), '3 ligne(s) lue(s), 2 retenue(s)');
  await expectText(`${testId('import-lines')} tr[data-status="refused"]`, 'ZZ9');
  await station('import-preview');
  await page.click(testId('import-run'));
  await expectText(testId('import-report'), 'Tâches créées : 2');
  await page.click(testId('import-close'));
  await gone(testId('import-wizard'));
  await go('#/projects');
  await page.waitForSelector(testId('projects-page'));
  await openRow(testId('projects-page'), 'Chantier');
  await page.waitForSelector(testId('project-page'));
  const siteHash = (await page.evaluate(() => location.hash)).split('/').slice(0, 3).join('/');
  const taskRows = `${testId('view-tasks')} tbody tr[data-row-id]`;
  await go(`${siteHash}/tasks`);
  await page.waitForSelector(`${taskRows} >> text=Charpente`);
  await page.keyboard.press('Control+z');
  await page.waitForSelector(taskRows, { state: 'detached' });
  await page.keyboard.press('Control+y');
  await page.waitForSelector(`${taskRows} >> text=Fondations`);

  step = 'generic: a document of the project with its file';
  await go(`${siteHash}/documents`);
  await page.waitForSelector(testId('view-documents'));
  await page.click(testId('documents-new'));
  await page.waitForSelector(testId('form-document'));
  await page.fill('#form-document-name', 'Plan de masse');
  await page.click(testId('form-submit'));
  await gone(testId('form-document'));
  const planCell = `${testId('grid-document')} tbody td[data-r="0"][data-column="documents.doc"]`;
  await page.dblclick(planCell);
  await page.waitForSelector(testId('drawer'));
  await page.click(`${testId('drawer')} [data-tab="panel:documents.file"]`);
  await pick(() => page.click(testId('documents-attach')), { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from('le plan') });
  await page.waitForSelector(`${PANEL}[data-state="present"]`);
  await expectText(testId('documents-path'), 'CH1\\GENERAL\\plan.pdf');
  await station('document-file');
  await page.click(testId('drawer-close'));
  await gone(testId('drawer'));

  step = 'generic: the project finished, archived with its file, gone, then imported back';
  await go(siteHash);
  await page.waitForSelector(testId('project-page'));
  await page.click(testId('project-edit'));
  await page.waitForSelector(testId('form-project'));
  await choose('form-project-status', 'Terminé');
  await page.click(testId('form-submit'));
  await saved();
  if (await page.locator(testId('drawer')).count()) { await page.click(testId('drawer-close')); await gone(testId('drawer')); }
  await go('#/settings/records/project');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=CH1`);
  await command('Archiver des projets', 'archive.archive');
  await page.waitForSelector(testId('archive-choose'));
  await expectText(testId('archive-choose'), 'espace de travail');
  await expectNoText(testId('archive-choose'), '{');
  await page.click(`${testId('archive-candidate')} input`);
  await station('archive-choose');
  await page.click(testId('archive-go'));
  await page.waitForSelector(testId('dialog-question'));
  const [box] = await Promise.all([page.waitForEvent('download'), page.click(`${testId('dialog-question')} [data-answer="yes"]`)]);
  if (!/^CH1-\d{4}-\d{2}-\d{2}\.zip$/.test(box.suggestedFilename())) throw new Error(`the archive was named ${box.suggestedFilename()}`);
  const boxPath = join(scratch, box.suggestedFilename());
  await box.saveAs(boxPath);
  await answer('1 projet(s) archivé(s)');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`, { state: 'detached' });
  await pick(() => command('Importer une archive', 'archive.import'), boxPath);
  await page.waitForSelector(testId('archive-preview'));
  await expectText(testId('archive-question'), 'Importer le projet CH1');
  await page.click(testId('archive-import-go'));
  await answer('CH1');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=CH1`);
  await go(`${siteHash}/documents`);
  await page.waitForSelector(`${testId('grid-document')} tbody tr[data-row-id] >> text=Plan de masse`);
  const [plan] = await Promise.all([page.waitForEvent('download'), page.click(`${planCell} ${testId('documents-mark')}`)]);
  if (readFileSync(await plan.path(), 'utf8') !== 'le plan') throw new Error('the file of the document did not come back with the archive');

  step = 'generic: the workspace verified, exported with its file, erased and read back';
  await dismissNotes();
  await command('Vérifier', 'maintenance.verify');
  await page.waitForSelector(testId('verify-dialog'));
  if ((await page.getAttribute(testId('verify-report'), 'data-problems')) !== '0') throw new Error(`the verification reports problems: ${await textOf(testId('verify-report'))}`);
  await station('verify');
  await page.keyboard.press('Escape');
  await gone(testId('verify-dialog'));
  await saved();
  const [whole] = await Promise.all([page.waitForEvent('download'), command('Exporter l', 'workspace.export')]);
  if (!whole.suggestedFilename().endsWith('.zip')) throw new Error(`the workspace with files was exported as ${whole.suggestedFilename()}`);
  const wholePath = join(scratch, whole.suggestedFilename());
  await whole.saveAs(wholePath);
  await dismissNotes();
  await command('Démarrer un autre', 'workspace.new');
  await answer('', 'yes');
  await page.waitForSelector(testId('first-run'));
  await pick(() => page.click(testId('first-run-import')), wholePath);
  await page.waitForSelector(testId('projects-page'));
  await expectText(testId('projects-page'), 'Chantier');
  await go(`${siteHash}/tasks`);
  await page.waitForSelector(`${taskRows} >> text=Charpente`);
  await go('#/referentials/person');
  await expectText(testId('referential-list'), 'Ana Diaz');
  await go(`${siteHash}/documents`);
  await page.waitForSelector(`${testId('grid-document')} tbody tr[data-row-id] >> text=Plan de masse`);
  const [back] = await Promise.all([page.waitForEvent('download'), page.click(`${planCell} ${testId('documents-mark')}`)]);
  if (readFileSync(await back.path(), 'utf8') !== 'le plan') throw new Error('the file of the document did not come back with the workspace');
  await saved();
  await context.close();

  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke-journey: ok (tracker: fresh workspace, Getting Started to its end with the WATS workbook previewed, imported, undone and redone, templates applied and dates calculated; referentials: supplier added, where used, replaced everywhere and undone, configuration verified; file attached; project closed, archived with its file, gone, imported back, deleted, refused, restored; installation verified; workspace exported with its files, erased and read back; generic: onboarding, a person, tasks imported after the preview, undone and redone, file attached, project archived with its file and imported back, verified, workspace exported, erased and read back).');
} catch (error) {
  console.error(`smoke-journey: FAILED at "${step}"\n${error instanceof Error ? error.message : String(error)}`);
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => {});
  if (problems.length > 0) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
  await browser.close();
}
