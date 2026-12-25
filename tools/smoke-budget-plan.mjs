// The generic leg of the smoke test of the budget (tools/smoke-budget.mjs): the versions of the plan on the
// generic pack (F-PLN-18..22, F-BUD-32..37 on another pack). A task carries a planned cost; Start Revision
// copies the forecast in a draft, Apply Revision approves it under a name, the version comes in force and
// one Undo gives the draft back. The same windows as the baseline of the Tracker, in the words of this pack.
import { testId } from './smoke-kit.mjs';

const MANAGER = testId('versions-manager');

/** `browser`, `url` and `problems` are those of the main script; `step` names the step played, `front` the page in front. */
export async function planVersions({ browser, url, problems, step, front, today }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' });
  const page = await context.newPage();
  front(page);
  page.setDefaultTimeout(10_000);
  await page.clock.setFixedTime(today);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console error: ${message.text()}`); });
  const shows = (selector, wanted) => page.waitForFunction(
    ([at, value]) => (document.querySelector(at)?.textContent ?? '').replace(/\s+/g, ' ').includes(value), [selector, wanted],
  ).catch(async () => { throw new Error(`expected "${wanted}" in ${selector}, found "${await page.innerText(selector).catch(() => '(nothing)')}"`); });
  const command = async (typed, id) => {
    await page.keyboard.press('Control+K');
    await page.waitForSelector(testId('palette'));
    await page.keyboard.type(typed);
    await page.click(`[data-palette-id="command:${id}"]`);
  };
  const states = () => page.$$eval(`${testId('versions-table')} ${testId('versions-state')}`, (cells) => cells.map((cell) => cell.textContent.trim()));

  step('generic: a project and a task with a planned cost over a month');
  await page.goto(url);
  await page.click(testId('first-run-generic'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-name', 'Site web');
  await page.fill('#form-project-code', 'WEB');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const project = (await page.evaluate(() => location.hash)).split('/').slice(0, 3).join('/');
  await page.evaluate((hash) => { location.hash = `${hash}/tasks`; }, project);
  await page.fill(`${testId('grid-workItem')} ${testId('grid-add')}`, 'Étude');
  await page.keyboard.press('Enter');
  const row = page.locator(`${testId('grid-workItem')} tbody tr[data-row-id]`).filter({ hasText: 'Étude' }).first();
  await row.hover();
  await row.locator(testId('row-open')).click();
  await page.fill('#form-workItem-start', '2026-12-01');
  await page.fill('#form-workItem-due', '2026-12-31');
  await page.fill('#form-workItem-cost', '900');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('form-workItem'), { state: 'detached' });

  step('generic: the plan has no version yet; Start Revision copies the forecast of the tasks in a draft');
  await page.evaluate((hash) => { location.hash = `${hash}/budget`; }, project);
  await page.waitForSelector(testId('pivot'));
  await command('versions', 'budget.versions');
  await page.waitForSelector(testId('versions-empty'));
  await page.click(testId('versions-start-open'));
  await page.waitForSelector(testId('versions-start'));
  await page.click(testId('versions-start-ok'));
  await page.waitForSelector(testId('versions-start'), { state: 'detached' });
  // What the draft holds is said: the amount copied, to the cent.
  await shows(testId('dialog-message'), '900');
  await page.click(`${testId('dialog-message')} [data-answer="ok"]`);
  await page.waitForSelector(testId('versions-table'));
  if (JSON.stringify(await states()) !== JSON.stringify(['Brouillon'])) throw new Error(`the first version should be a draft: ${JSON.stringify(await states())}`);

  step('generic: a version is approved by someone, comes in force, and one Undo gives the draft back');
  await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button[aria-label]').forEach((button) => button.click()));
  await page.waitForSelector(testId('toast'), { state: 'detached' });
  await page.click(testId('versions-apply-open'));
  await page.waitForSelector(testId('versions-apply'));
  await page.fill('#versions-approver', '');
  await page.click(testId('versions-apply-ok'));
  // Without a name the approval is refused and the window stays.
  await page.waitForSelector(testId('dialog-message'));
  await page.click(`${testId('dialog-message')} [data-answer="ok"]`);
  await page.fill('#versions-approver', 'Ana');
  await page.click(testId('versions-apply-ok'));
  await page.waitForSelector(testId('versions-apply'), { state: 'detached' });
  await page.waitForFunction((at) => document.querySelector(at)?.textContent.trim() === 'En vigueur', `${testId('versions-table')} ${testId('versions-state')}`);
  await shows(MANAGER, 'Ana');
  await page.click(`${testId('toast')} .toast__action`);
  await page.waitForFunction((at) => document.querySelector(at)?.textContent.trim() === 'Brouillon', `${testId('versions-table')} ${testId('versions-state')}`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(MANAGER, { state: 'detached' });
  await page.waitForSelector(`${testId('save-state')}[data-state="saved"]`);
  await context.close();
}
