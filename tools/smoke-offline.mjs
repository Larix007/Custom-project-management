// The single file stands alone (architecture § 1): dist/jalons.html is opened from file:// with
// each pack, in French and in English, its demonstration loaded; every page of the shell and every
// view of a project is shown, with the help, the palette and the history panel. Not one request
// may leave the file and the console must stay free of errors. The size of the file is printed.
//   npm run build && node tools/smoke-offline.mjs
import { statSync } from 'node:fs';
import { openStage, testId } from './smoke-kit.mjs';

const NAME = 'smoke-offline';
const PACKS = ['generic', 'tracker'];
const LANGUAGES = [
  { code: 'fr', locale: 'fr-FR', preferences: 'Préférences' },
  { code: 'en', locale: 'en-US', preferences: 'Preferences' },
];
/** The pages of the shell a route opens; a pack that does not offer one shows "not available", which is fine. */
const PAGES = ['projects', 'dashboard', 'templates', 'settings', 'settings/restore', 'preferences', 'preferences/shortcuts', 'configuration', 'referentials'];
const SETTLE_MS = 250;

const t = await openStage(NAME);
const { saved, go, gone } = t;
const seen = [];

/** Lets the page draw and its effects run, so that an error raised late is still caught. */
const settle = () => t.page.waitForTimeout(SETTLE_MS);

async function loadDemonstration() {
  const page = t.page;
  await page.waitForSelector(testId('load-demo'));
  await page.click(testId('load-demo'));
  // A pack reports its demonstration in a note or in a message to acknowledge.
  const rows = `${testId('grid-project')} tbody tr[data-row-id]`;
  await Promise.race([page.waitForSelector(testId('dialog-message')), page.waitForSelector(rows)]);
  if (await page.locator(testId('dialog-message')).count()) await page.click(`${testId('dialog-message')} [data-answer="ok"]`);
  await page.waitForSelector(rows);
  await saved();
  return page.getAttribute(rows, 'data-row-id');
}

async function chooseLanguage(language) {
  const page = t.page;
  await go('#/preferences');
  const setting = testId('setting-ui.language');
  await page.waitForSelector(setting);
  await page.click(`${setting} .select__button`);
  await page.click(`[role="option"][data-value="${language.code}"]`);
  // The workspace is opened again in the language chosen: the page says its own name in it.
  await page.waitForFunction((wanted) => (document.querySelector('.page__title')?.textContent ?? '').trim() === wanted, language.preferences);
  await saved();
}

async function tourOfPages() {
  for (const hash of PAGES) {
    await go(`#/${hash}`);
    await t.page.waitForFunction((wanted) => location.hash === `#/${wanted}`, hash);
    await settle();
  }
}

/** Every tab of the project page, in turn; returns the views shown. */
async function tourOfViews(projectId) {
  const page = t.page;
  await go(`#/projects/${projectId}`);
  await page.waitForSelector(testId('project-page'));
  const tabs = await page.evaluate(() => Array.from(document.querySelectorAll('.page__tabs [data-tab]'), (tab) => tab.dataset.tab ?? ''));
  if (tabs.length === 0) throw new Error('the project page shows no view');
  for (const tab of tabs) {
    await page.click(`.page__tabs [data-tab="${tab}"]`);
    await page.waitForSelector(`.page__tabs [data-tab="${tab}"][aria-selected="true"]`);
    await settle();
  }
  return tabs;
}

async function overlays() {
  const page = t.page;
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.keyboard.press('Escape');
  await gone(testId('palette'));
  await page.keyboard.press('F1');
  await page.waitForSelector(testId('help-panel'));
  await settle();
  await page.keyboard.press('Escape');
  await gone(testId('help-panel'));
}

try {
  for (const pack of PACKS) {
    for (const language of LANGUAGES) {
      const before = t.problems.length;
      const context = await t.open(language.locale);
      t.pack = pack;
      t.step = `${pack}, ${language.code}: the file opens on the first-run screen`;
      await t.page.waitForSelector(testId('first-run'));
      await t.page.click(testId(`first-run-${pack}`));
      await t.page.waitForSelector(testId('projects-page'));
      t.step = `${pack}, ${language.code}: the demonstration is loaded`;
      const projectId = await loadDemonstration();
      t.step = `${pack}, ${language.code}: the language of the interface is chosen`;
      await chooseLanguage(language);
      t.step = `${pack}, ${language.code}: every page of the shell`;
      await tourOfPages();
      t.step = `${pack}, ${language.code}: every view of a project`;
      const views = await tourOfViews(projectId);
      t.step = `${pack}, ${language.code}: the palette and the help`;
      await overlays();
      t.step = `${pack}, ${language.code}: the file is opened again`;
      await t.page.reload();
      await t.page.waitForSelector(testId('project-page'));
      await settle();
      const problems = t.problems.slice(before);
      if (problems.length > 0) throw new Error(`${problems.length} problem(s):\n${problems.join('\n')}`);
      seen.push(`${pack}/${language.code}: ${views.length} views`);
      await context.close();
    }
  }
  const kiloBytes = (statSync(t.file).size / 1024).toFixed(1);
  console.log(`${NAME}: ok (file://, no request, no console error; ${seen.join('; ')}; dist/jalons.html ${kiloBytes} kB)`);
} catch (error) {
  await t.failed(error);
} finally {
  await t.browser.close();
}
