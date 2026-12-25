// End-to-end smoke test of the documents and of the project archives on the
// Tracker pack, on the built single file: a document is created in the
// Documents view of a project; a file is attached from its "File" tab and
// filed under <project number>\<type code>; the Doc mark of the grid says Yes
// and hands the file back; it is replaced by a file of the same name once
// the question is answered, detached, and a link to a page is kept instead;
// a quote of the PN Level shows its state; the library window counts the
// files; the workspace is exported as one bundle with its files. Then the
// project is closed, archived to its own file (it leaves the tracker),
// imported back from that file after the preview, and the import is undone.
// Run after a build: npm run build && node tools/smoke-documents.mjs.
// SMOKE_SHOT=<file.png> keeps a screenshot of the page when a step fails.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = resolve(root, 'dist/jalons.html');
if (!existsSync(file)) {
  console.error('smoke:documents: dist/jalons.html is missing. Run "npm run build" first.');
  process.exit(1);
}
const url = pathToFileURL(file).href;
const { chromium } = createRequire(import.meta.url)('playwright');

const testId = (id) => `[data-testid="${id}"]`;
const PANEL = testId('documents-panel');
const FILE_TAB = `${testId('drawer')} [data-tab="panel:documents.file"]`;

const browser = await chromium.launch();
const problems = [];
let step = 'start';
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, locale: 'en-US', acceptDownloads: true });
  page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  const shows = (selector, wanted) => page.waitForFunction(
    ([at, value]) => {
      const node = document.querySelector(at);
      // A long message is shown in a text area: its value is read with the text.
      const text = `${node?.textContent ?? ''} ${[...(node?.querySelectorAll('textarea') ?? [])].map((area) => area.value).join(' ')}`;
      return text.replace(/\s+/g, ' ').includes(value);
    }, [selector, wanted],
  ).catch(async () => { throw new Error(`expected "${wanted}" in ${selector}, found "${await page.innerText(selector).catch(() => '(nothing)')}"`); });
  const command = async (typed, id) => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector(testId('palette'));
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  const answer = (which) => page.click(`${testId('dialog-question')} [data-answer="${which}"]`);
  const acknowledge = async (wanted) => {
    const said = `${testId('dialog-message')}, ${testId('dialog-report')}`;
    await page.waitForSelector(said);
    if (wanted) await shows(said, wanted);
    await page.click(`:is(${said}) [data-answer="ok"]`);
    await page.waitForSelector(said, { state: 'detached' });
  };
  const go = (hash) => page.evaluate((to) => { location.hash = to; }, hash);
  const choose = async (field, label) => {
    await page.click(`#${field}`);
    await page.click(`[role="option"]:has-text("${label}")`);
  };
  const pick = async (trigger, picked) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger()]);
    await chooser.setFiles(picked);
  };
  const docCell = `${testId('grid-externalRef')} tbody td[data-r="0"][data-column="documents.doc"]`;
  const openFileTab = async () => {
    await page.dblclick(docCell);
    await page.waitForSelector(testId('drawer'));
    await page.click(FILE_TAB);
    await page.waitForSelector(PANEL);
  };

  step = 'first run on the Tracker pack: a project, a part and a PN Level';
  await page.goto(url);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const projectHash = (await page.evaluate(() => location.hash)).split('/').slice(0, 3).join('/');
  await go('#/settings/records/part');
  await page.click(testId('records-add'));
  await page.fill('#form-part-number', '0332417130');
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await go('#/settings/records/transition');
  await page.click(testId('records-add'));
  await page.waitForSelector(testId('form-transition'));
  await choose('form-transition-project', 'P-100');
  await choose('form-transition-part', '0332417130');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-transition'), { state: 'detached' });

  step = 'the Documents view of the project: a document is created, attached to the project';
  await go(`${projectHash}/documents`);
  await page.waitForSelector(testId('view-documents'));
  await page.click(testId('documents-new'));
  await page.waitForSelector(testId('form-externalRef'));
  await choose('form-externalRef-type', 'Export Review Form');
  await page.fill('#form-externalRef-number', 'ERF-1');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-externalRef'), { state: 'detached' });
  await page.waitForSelector(`${testId('grid-externalRef')} tbody tr[data-row-id] >> text=ERF-1`);

  step = 'the File tab: a program is refused, a file is filed under <project number>\\<type code>';
  await openFileTab();
  await page.waitForSelector(`${PANEL}[data-state="none"]`);
  await pick(() => page.click(testId('documents-attach')), { name: 'setup.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') });
  await acknowledge('The tool does not open program files');
  await pick(() => page.click(testId('documents-attach')), { name: 'form.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('first version') });
  await page.waitForSelector(`${PANEL}[data-state="present"]`);
  await shows(testId('documents-path'), 'P-100\\ERF\\form.docx');
  await page.click(testId('drawer-close'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });

  step = 'the Doc mark of the grid says Yes and hands the file back';
  await shows(docCell, 'Yes');
  const [handed] = await Promise.all([page.waitForEvent('download'), page.click(`${docCell} ${testId('documents-mark')}`)]);
  if (handed.suggestedFilename() !== 'form.docx') throw new Error(`the file was handed back as ${handed.suggestedFilename()}`);
  if (readFileSync(await handed.path(), 'utf8') !== 'first version') throw new Error('the file handed back is not the one attached');

  step = 'replacing by a file of the same name asks first, then overwrites';
  await openFileTab();
  await pick(() => page.click(testId('documents-replace')), { name: 'form.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('second version') });
  await shows(testId('dialog-question'), 'Yes: overwrite it. The version filed now is lost.');
  await answer('yes');
  await page.waitForSelector(testId('dialog-question'), { state: 'detached' });
  const [again] = await Promise.all([page.waitForEvent('download'), page.click(testId('documents-open'))]);
  if (readFileSync(await again.path(), 'utf8') !== 'second version') throw new Error('the file was not replaced');

  step = 'the workspace is exported as one bundle with its files';
  await page.click(testId('drawer-close'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  const [bundle] = await Promise.all([page.waitForEvent('download'), command('Export', 'workspace.export')]);
  if (!bundle.suggestedFilename().endsWith('.zip')) throw new Error(`the workspace with files was exported as ${bundle.suggestedFilename()}`);
  const zipped = readFileSync(await bundle.path());
  if (!zipped.includes(Buffer.from('files/P-100/ERF/form.docx')) || !zipped.includes(Buffer.from('workspace.json'))) throw new Error('the bundle does not carry the workspace and its file');

  step = 'the library window counts the files and keeps the limits';
  await command('Document Library', 'documents.library');
  await page.waitForSelector(testId('documents-library-dialog'));
  await shows(testId('documents-library-files'), 'Files kept on this device: 1');
  await page.fill('#documents-library-max', '5');
  await page.click(testId('documents-library-save'));
  await page.waitForSelector(testId('documents-library-dialog'), { state: 'detached' });

  step = 'detaching keeps the file in the library; a link to a page is kept instead';
  await openFileTab();
  await page.click(testId('documents-detach'));
  await shows(testId('dialog-question'), 'STAYS');
  await answer('yes');
  await page.waitForSelector(`${PANEL}[data-state="none"]`);
  await page.click(testId('documents-link'));
  await page.waitForSelector(testId('documents-link-dialog'));
  await page.fill('#documents-link-url', 'not a page');
  await page.click(testId('documents-link-keep'));
  await shows(testId('documents-link-dialog'), 'is not the address of a page');
  await page.fill('#documents-link-url', 'https://example.org/erf-1.pdf');
  await page.click(testId('documents-link-keep'));
  await page.waitForSelector(`${PANEL}[data-state="link"]`);
  await page.click(testId('drawer-close'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  await shows(docCell, 'Link');

  step = 'the Quotes view: a quote of the PN Level shows its state';
  await go(`${projectHash}/quotes`);
  await page.waitForSelector(testId('view-quotes'));
  await page.click(`${testId('view-quotes')} ${testId('records-add')}`);
  await page.waitForSelector(testId('form-quote'));
  await page.click(testId('form-submit'));
  await shows(testId('form-errors'), 'at least one piece of information');
  await page.fill('#form-quote-number', 'Q-9');
  await page.click(testId('form-submit'));
  await shows(testId('form-errors'), 'A quote belongs to a PN Level');
  await choose('form-quote-transition', '0332417130');
  // R-GAP-07: what is wrong with a quote is listed together, one line per reason, in the words of the Tracker.
  await page.fill('#form-quote-receivedOn', '2026-05-02');
  await page.fill('#form-quote-expiresOn', '2026-05-01');
  await page.fill('#form-quote-nre', '-5');
  await page.click(testId('form-submit'));
  await shows(testId('form-errors'), 'Expires On (2026-05-01) is before Received On (2026-05-02).');
  await shows(testId('form-errors'), 'NRE cannot be negative (got -5).');
  if ((await page.locator(`${testId('form-errors')} li`).count()) !== 2) throw new Error(`the two reasons of the quote should be two lines: ${await page.innerText(testId('form-errors'))}`);
  await page.fill('#form-quote-receivedOn', '');
  await page.fill('#form-quote-expiresOn', '');
  await page.fill('#form-quote-nre', '');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-quote'), { state: 'detached' });
  await shows(`${testId('grid-quote')} tbody td[data-r="0"][data-column="documents.state"]`, 'No expiry');

  step = 'Archive Projects: nothing while the project is open; closed, it leaves the tracker with its own file';
  await command('Archive Projects', 'archive.archive');
  await page.waitForSelector(testId('archive-choose'));
  await page.waitForSelector(testId('archive-none'));
  await page.click(`${testId('archive-choose')} button:has-text("Cancel")`);
  await page.waitForSelector(testId('archive-choose'), { state: 'detached' });
  await page.click(testId('project-edit'));
  await page.waitForSelector(testId('form-project'));
  await choose('form-project-status', 'COMPLETED');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  await page.click(testId('drawer-close'));
  await page.waitForSelector(testId('drawer'), { state: 'detached' });
  await go('#/settings/records/project');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=P-100`);
  await command('Archive Projects', 'archive.archive');
  await page.waitForSelector(testId('archive-choose'));
  await shows(testId('archive-candidate'), 'P-100 - Alpha (COMPLETED)');
  await page.click(`${testId('archive-candidate')} input`);
  await shows(testId('archive-selected'), '1 project selected');
  await page.click(testId('archive-go'));
  await shows(testId('dialog-question'), 'Archive 1 project(s)?');
  const [archive] = await Promise.all([page.waitForEvent('download'), answer('yes')]);
  if (!/^P-100-\d{4}-\d{2}-\d{2}\.json$/.test(archive.suggestedFilename())) throw new Error(`the archive was named ${archive.suggestedFilename()}`);
  const archivePath = await archive.path();
  const written = JSON.parse(readFileSync(archivePath, 'utf8'));
  if (written.format !== 'tracker-project-archive' || written.projectNumber !== 'P-100') throw new Error('the archive file is not the one of the project');
  await acknowledge('1 project(s) archived');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`, { state: 'detached' });

  step = 'Import Archive: the preview says what comes back, then the project is here again with its documents';
  await pick(() => command('Import Archive', 'archive.import'), { name: archive.suggestedFilename(), mimeType: 'application/json', buffer: readFileSync(archivePath) });
  await page.waitForSelector(testId('archive-preview'));
  await shows(testId('archive-question'), 'Import the project P-100 - Alpha');
  await shows(testId('archive-preview'), 'tb_external_refs');
  await page.click(testId('archive-import-go'));
  await acknowledge('The project P-100 - Alpha was imported');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=P-100`);
  await go(`${projectHash}/documents`);
  await page.waitForSelector(`${testId('grid-externalRef')} tbody tr[data-row-id] >> text=ERF-1`);
  await shows(docCell, 'Link');

  step = 'the same archive is refused while the project is here; one undo takes the import back';
  await pick(() => command('Import Archive', 'archive.import'), { name: archive.suggestedFilename(), mimeType: 'application/json', buffer: readFileSync(archivePath) });
  await acknowledge('a project is never imported twice');
  await go('#/settings/records/project');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id] >> text=P-100`);
  await page.keyboard.press('Control+z');
  await page.waitForSelector(`${testId('grid-project')} tbody tr[data-row-id]`, { state: 'detached' });

  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  console.log('smoke:documents: OK - document created in the Documents view; program refused, file filed under P-100\\ERF, handed back from the Doc mark, replaced after the question, detached, link kept; quote state shown; library window; workspace exported as a bundle with its file; project closed, archived to its own file and gone, imported back after the preview, refused twice, import undone.');
} catch (error) {
  if (process.env.SMOKE_SHOT && page) await page.screenshot({ path: process.env.SMOKE_SHOT }).catch(() => undefined);
  console.error(`smoke:documents: FAILED at step "${step}": ${error.message}${problems.length > 0 ? `\n${problems.join('\n')}` : ''}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
