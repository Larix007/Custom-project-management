// End-to-end smoke test of what every screen owes its user, on the built
// single file: the language the document says (R-APP-22), the focus that goes
// back to the control a drawer, the history or the palette was opened from
// (F-APP-39), the view printed - every row and column, the titles, no control,
// black on white whatever the theme (F-APP-06, C-VAR-55) - and the chart of
// the Gantt drawn on the surface of the dark theme. On the generic pack in
// French, then on the Tracker pack in English.
// Run after a build: npm run build && node tools/smoke-access.mjs.
import { openStage, testId } from './smoke-kit.mjs';

const t = await openStage('smoke:access');
const { go, gone } = t;

const focused = () => t.page.evaluate(() => {
  const active = document.activeElement;
  return active && active !== document.body ? active.dataset?.testid ?? active.closest('[data-testid]')?.dataset.testid ?? active.tagName : 'BODY';
});
const expectFocus = async (wanted, after) => {
  await t.page.waitForFunction((id) => {
    const active = document.activeElement;
    return active && active !== document.body && active.closest('[data-testid]')?.dataset.testid === id;
  }, wanted, { timeout: 3000 }).catch(async () => { throw new Error(`${after}: the focus is on ${await focused()}, not on ${wanted}`); });
};
/** The luminance (0 black, 1 white) of the background an element is drawn on. */
const lightness = (selector) => t.page.evaluate((at) => {
  let node = document.querySelector(at);
  if (!node) return -1;
  let found = null;
  while (node && !found) {
    const parts = getComputedStyle(node).backgroundColor.match(/[\d.]+/g).map(Number);
    if ((parts[3] ?? 1) > 0.9) found = parts;
    node = node.parentElement;
  }
  return found ? (0.2126 * found[0] + 0.7152 * found[1] + 0.0722 * found[2]) / 255 : 1;
}, selector);

const setTheme = async (wanted) => {
  if (await t.page.evaluate(() => document.documentElement.dataset.theme) !== wanted) await t.page.click('button.rail__entry--button >> nth=-1');
  await t.page.waitForFunction((theme) => document.documentElement.dataset.theme === theme, wanted);
};

async function play(pack, locale, wanted) {
  await t.open(locale);
  t.pack = pack;
  const { page } = t;
  t.step = `${pack}: the document says the language it is written in (R-APP-22)`;
  await page.click(testId(`first-run-${pack}`));
  await page.waitForSelector(testId('projects-page'));
  const spoken = await page.evaluate(() => document.documentElement.lang);
  if (spoken !== wanted) throw new Error(`lang="${spoken}", expected "${wanted}"`);
  await page.click(testId('load-demo'));
  await page.waitForSelector('[data-answer="ok"]', { timeout: 4000 }).then(() => page.click('[data-answer="ok"]')).catch(() => undefined);
  const first = page.locator(`${testId('projects-page')} tbody tr[data-row-id]`).first();
  await first.waitFor();
  await first.hover();
  await first.locator(testId('row-open')).click();
  await page.waitForSelector(testId('project-page'));

  t.step = `${pack}: the drawer, the palette and the history give the focus back (F-APP-39)`;
  await page.focus(testId('project-edit'));
  await page.keyboard.press('Enter');
  await page.waitForSelector(testId('drawer'));
  await page.keyboard.press('Escape');
  await gone(testId('drawer'));
  await expectFocus('project-edit', 'the form closed');
  await page.keyboard.press('Control+K');
  await page.waitForSelector(testId('palette'));
  await page.keyboard.press('Escape');
  await gone(testId('palette'));
  await expectFocus('project-edit', 'the palette closed');
  await page.focus(testId('open-history'));
  await page.keyboard.press('Enter');
  await expectFocus('history-panel', 'the history opened');
  await page.keyboard.press('Escape');
  await gone(testId('history-panel'));
  await expectFocus('open-history', 'the history closed');

  t.step = `${pack}: the view printed holds its rows and its columns, without a control, black on white in the dark theme (F-APP-06)`;
  await setTheme('dark');
  await page.locator('.page__tabs [role="tab"]').first().click();
  const grid = page.locator('.page__body .grid, .page .grid').first();
  await grid.waitFor();
  await page.evaluate(() => { window.print = () => { window.dispatchEvent(new Event('beforeprint')); window.printCalls = (window.printCalls ?? 0) + 1; }; });
  await page.emulateMedia({ media: 'print' });
  await t.page.keyboard.press('Control+p');
  await page.waitForFunction(() => window.printCalls === 1);
  const paper = await page.evaluate(() => {
    const table = document.querySelector('.grid--printing > .grid-print');
    const source = table?.parentElement;
    const seen = (selector) => [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0).map((node) => node.textContent.trim() || node.getAttribute('aria-label') || node.className);
    return {
      titles: table ? table.tHead.rows[table.tHead.rows.length - 1].cells.length : 0, columns: Number(source?.querySelector('.grid__scroll').getAttribute('aria-colcount')),
      rows: table?.tBodies[0].rows.length ?? 0, wanted: Number(source?.querySelector('.grid__scroll').getAttribute('aria-rowcount')) - 1,
      wide: table ? table.scrollWidth - table.parentElement.clientWidth : 0, head: table ? getComputedStyle(table.tHead).display : '',
      controls: seen('button.btn, input[type="search"], .rail, .topbar, .grid__table, .grid__status, .toggle'),
    };
  });
  if (paper.titles === 0 || paper.titles !== paper.columns || paper.rows !== paper.wanted) throw new Error(`the printed table is not the grid: ${JSON.stringify(paper)}`);
  if (paper.head !== 'table-header-group' || paper.wide > 1) throw new Error(`the titles are not repeated or the columns leave the page: ${JSON.stringify(paper)}`);
  if (paper.controls.length > 0) throw new Error(`controls are printed: ${paper.controls.join(' | ')}`);
  if (await lightness('.grid-print td') < 0.9) throw new Error('the printed page is dark');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({ media: 'screen' });
  if (await page.locator('.grid-print').count() > 0) throw new Error('the printed table stays on the screen');

  t.step = `${pack}: the Gantt is drawn on the dark surface, and printed as one sheet through the same command (C-VAR-55, F-PLN-23)`;
  await page.locator('.page__tabs [role="tab"]').filter({ hasText: 'Gantt' }).first().click();
  await page.waitForSelector(testId('gantt-body'));
  if (await lightness(testId('gantt-timeline')) > 0.2) throw new Error('the timeline stays light in the dark theme');
  const row = await page.evaluate(() => document.querySelector('[data-testid="gantt-body"] [data-part="row"]')?.getAttribute('fill') ?? '');
  if (row !== '' && parseInt(row.slice(1, 3), 16) > 90) throw new Error(`a row of the timeline is drawn light: ${row}`);
  await page.keyboard.press('Control+p');
  await page.waitForFunction(() => window.printCalls === 2 && document.querySelectorAll('.gantt__print svg').length === 1 && document.documentElement.classList.contains('gantt-printing'));
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.waitForFunction(() => document.querySelector('.gantt__print') === null && !document.documentElement.classList.contains('gantt-printing'));

  if (pack === 'generic') {
    t.step = 'generic: the language chosen in the preferences is the one the document says (R-APP-22)';
    await go('#/preferences');
    const language = '[id="setting-ui.language"]';
    await page.waitForSelector(language);
    if (await page.locator(`select${language}`).count() > 0) await page.selectOption(language, 'en');
    else { await page.click(language); await page.click('[role="option"]:has-text("English")'); }
    await page.waitForFunction(() => document.documentElement.lang === 'en');
  }
  await page.context().close();
}

try {
  await play('generic', 'fr-FR', 'fr');
  await play('tracker', 'en-US', 'en');
  if (t.problems.length > 0) throw new Error('problems were seen on the way');
  console.log('smoke:access: the language, the focus, the printed page and the dark chart are right on both packs');
} catch (error) {
  await t.failed(error);
} finally {
  await t.browser.close();
}
