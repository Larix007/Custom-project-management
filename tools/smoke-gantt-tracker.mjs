// The Tracker leg of the smoke test of the Gantt (tools/smoke-gantt.mjs): a Tracker workspace typed by
// hand, its Gantt Chart with its rows, its colours and its exact wording, Gantt Settings... and Baseline...
import { testId, showEveryType } from './smoke-kit.mjs';

const BODY = testId('gantt-body');

/** `g`: the gestures of the main script, `g.step` names the step played and `g.front` the page in front. */
export async function trackerGantt(g) {
  const { open, saved, expectText, check, command, count, openGantt } = g;
  // ------------------------------------------------------------------ Tracker pack
  g.step('a Tracker workspace: a project, a PN Level and two dated activities typed in the Schedule');
  const page = await open('en-US');
  g.front(page);
  await page.click(testId('first-run-tracker'));
  await page.waitForSelector(testId('projects-page'));
  await page.click(testId('empty-new-project'));
  await page.fill('#form-project-number', 'P-100');
  await page.fill('#form-project-name', 'Alpha');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('project-page'));
  const tracker = await page.evaluate(() => location.hash.split('/').slice(0, 3).join('/'));
  await page.evaluate(() => { location.hash = '#/settings/records/part'; });
  await page.waitForSelector(testId('records-add'));
  // What is typed as soon as the form shows stays: the form never starts again from its defaults once it is drawn.
  const typedAtOnce = await page.evaluate(async (add) => {
    document.querySelector(add).click();
    await new Promise((done) => setTimeout(done, 0));
    const field = document.querySelector('#form-part-number');
    if (!field) return null;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '0332417130');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((done) => setTimeout(done, 300));
    return document.querySelector('#form-part-number')?.value ?? null;
  }, testId('records-add'));
  if (typedAtOnce === null) await page.fill('#form-part-number', '0332417130');
  else check(typedAtOnce === '0332417130', `the Part Number typed as the form showed was lost: the field holds "${typedAtOnce}"`);
  await page.fill('#form-part-description', 'Bracket');
  await page.click(testId('form-submit'));
  await page.waitForSelector(`${testId('grid-part')} tbody tr[data-row-id] >> text=0332417130`);
  await showEveryType(page);
  await page.evaluate((hash) => { location.hash = hash; }, `${tracker}/pnSchedule`);
  await page.click(testId('matrix-add-line'));
  await page.waitForSelector(testId('form-transition'));
  await page.click('#form-transition-part');
  await page.click('[role="option"]:has-text("0332417130")');
  await page.click(testId('form-submit'));
  await page.waitForSelector(testId('form-transition'), { state: 'detached' });
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  for (const [column, date] of [['t:LAUNCH_LINK_CR', soon], ['t:LAUNCH_5012_APPROVAL', '2031-03-14']]) {
    const cell = `${testId('grid-matrix-line')} tbody td[data-r="0"][data-column="${column}"]`;
    await page.click(cell);
    await page.keyboard.type(date);
    await page.keyboard.press('Enter');
    await page.waitForFunction(([selector, wanted]) => (document.querySelector(selector)?.textContent ?? '').includes(wanted), [cell, date]);
  }
  await saved();

  g.step('the Gantt Chart of the Tracker: its rows, its bars and its exact wording');
  await openGantt('Gantt Chart');
  await expectText(testId('gantt-info'), 'Scope: P-100 - Alpha | Weekly | Closed activities hidden | 2 activities | As of ');
  await expectText(testId('gantt-legend'), 'Red overdue, yellow within 14 days, blue completed, grey cancelled,');
  await expectText(testId('gantt-legend'), 'red line today');
  await expectText(`${testId('gantt-grid')} thead`, 'Item');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--root`)) === 1, 'the project has no row');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--line`)) === 1, 'the part has no row');
  check((await count(`${testId('gantt-grid')} tr.gantt__row--item`)) === 2, 'the two activities have no row');
  await expectText(`${testId('gantt-grid')} tr.gantt__row--root`, 'P-100 - Alpha');
  await expectText(`${testId('gantt-grid')} tr.gantt__row--line`, '0332417130');
  // The activity due within 14 days is drawn in the "near" yellow of the Tracker.
  const near = await page.evaluate((body) => [...document.querySelectorAll(`${body} [data-part="bar"]`)].map((bar) => (bar.getAttribute('fill') ?? '').toLowerCase()), BODY);
  check(near.includes('#ffffcc'), `no bar in the "near" colour of the Tracker (fills: ${near.join(', ')})`);

  g.step('the menu of a row of the Gantt Chart: the entries of the other subsystems, on the PN Level of the row (F-PLN-35)');
  await page.click(`${testId('gantt-grid')} tbody tr[data-row-id] >> nth=1`, { button: 'right' });
  await page.waitForSelector('[role="menuitem"][data-command="window.suppliers"]');
  const entries = await page.$$eval('[role="menuitem"]', (nodes) => nodes.map((node) => `${node.getAttribute('data-command')}=${node.textContent.trim()}${node.disabled ? ' (off)' : ''}`));
  if (process.env.SMOKE_FIELDS) console.log(entries.join('\n'));
  for (const wanted of ['window.tasks', 'window.suppliers', 'budget.open', 'menu.Doc_References', 'menu.Doc_Quotes', 'nav.projects', 'menu.Sch_EntityPart', 'window.pnLevels', 'menu.Sch_EntityActivity']) {
    check(entries.some((entry) => entry.startsWith(`${wanted}=`)), `the menu of a row of the Gantt Chart lacks ${wanted}: ${entries.join(' | ')}`);
  }
  check(!entries.some((entry) => entry.includes(' › ')), `an entry of the menu reads by its place in the ribbon: ${entries.join(' | ')}`);
  check(entries.some((entry) => entry.startsWith('window.suppliers=') && !entry.endsWith('(off)')), 'Suppliers... is greyed on a row of a PN Level');
  await page.keyboard.press('Escape');

  g.step('Gantt Settings... of the Tracker: its captions, saved in ONE gesture that Undo takes back');
  await command('Gantt Settings', 'gantt.settings');
  await page.waitForSelector(testId('gantt-settings'));
  await expectText(testId('gantt-settings'), 'Time scale');
  await expectText(testId('gantt-settings'), 'Task rows');
  await expectText(testId('gantt-settings'), 'Milestones');
  await page.check(testId('gantt-settings-closed'));
  await page.check(testId('gantt-level-markers'));
  await page.click(testId('gantt-settings-ok'));
  await page.waitForSelector(testId('gantt-settings'), { state: 'detached' });
  await expectText(testId('gantt-info'), 'Closed activities shown');
  await expectText(testId('gantt-legend'), "Milestone (its state's colour; orange border: required missing)");
  await saved();

  g.step('Baseline... without any version: the message of the Tracker');
  await command('Baseline...', 'gantt.baseline');
  await page.waitForSelector(testId('gantt-baseline'));
  await expectText(testId('gantt-baseline'), 'P-100');
  await page.keyboard.press('Escape');
  await page.waitForSelector(testId('gantt-baseline'), { state: 'detached' });
  await page.context().close();
}
