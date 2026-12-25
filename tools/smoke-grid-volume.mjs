// The volume leg of the smoke test of the grid (tools/smoke-grid.mjs): 50,000 rows x 200 columns on the
// workbench - rendered, scrolled, jumped to the last cell and sorted within the limits.
// Generous limits: they catch a grid that stopped being virtualised, not a slow machine.
const LIMITS = { renderMs: 3000, frameP95Ms: 120, frameMedianMs: 50, cells: 6000, jumpMs: 1500, sortMs: 6000 };
const STRESS = { rows: 50000, cols: 200 };
const FRAMES = 120;

/** `g`: the page and the gestures of the main script; `g.step` names the step played. */
export async function gridVolume(g) {
  const { page, LAB, cell, header, headerOrder, shot, toTop } = g;
  g.step('performance: render 50,000 rows x 200 columns');
  await page.evaluate(() => { location.hash = '#/dev/grid'; });
  await page.waitForSelector(`${LAB} tbody tr[data-row-id]`);
  const render = await page.evaluate(async ({ rows }) => {
    const button = Array.from(document.querySelectorAll('[data-testid="grid-lab"] [role="radio"], [data-testid="grid-lab"] button')).find((node) => /50.?000/.test(node.textContent ?? ''));
    const start = performance.now();
    button.click();
    for (;;) {
      await new Promise((done) => requestAnimationFrame(done));
      if (document.querySelector('[data-testid="grid-count"]')?.textContent?.replace(/\D/g, '') === String(rows)) break;
      if (performance.now() - start > 20000) throw new Error('the stress table did not show');
    }
    await new Promise((done) => requestAnimationFrame(done));
    return performance.now() - start;
  }, STRESS);
  const cells = await page.locator(`${LAB} td`).count();
  const drawnRows = await page.locator(`${LAB} tbody tr[data-row-id]`).count();
  const size = await page.evaluate((grid) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    return { height: scroller.scrollHeight, width: scroller.scrollWidth, view: scroller.clientHeight };
  }, LAB);
  if (size.height < STRESS.rows * 20 || size.width < STRESS.cols * 48) throw new Error(`the scroll area does not span the table: ${JSON.stringify(size)}`);

  g.step('performance: scroll');
  const scroll = (axis, delta) => page.evaluate(async ({ grid, axis: along, delta: by, frames }) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    const times = [];
    await new Promise((done) => requestAnimationFrame(done));
    let last = performance.now();
    for (let index = 0; index < frames; index++) {
      scroller[along] += by;
      await new Promise((done) => requestAnimationFrame(done));
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    times.sort((a, b) => a - b);
    const at = (share) => times[Math.min(times.length - 1, Math.floor(times.length * share))];
    return { median: at(0.5), p95: at(0.95), max: times[times.length - 1], position: scroller[along] };
  }, { grid: LAB, axis, delta, frames: FRAMES });
  const vertical = await scroll('scrollTop', 510);
  const firstRow = Number(await page.getAttribute(`${LAB} tbody tr[data-row-id]`, 'data-row-id'));
  if (!(firstRow > 1000)) throw new Error(`after scrolling down the rows drawn should be far from the top, first is ${firstRow}`);
  const horizontal = await scroll('scrollLeft', 180);
  const lastHeader = (await headerOrder()).pop();
  if (!/^c\d+$/.test(lastHeader) || Number(lastHeader.slice(1)) < 100) throw new Error(`after scrolling right the columns drawn should be far from the left, last is ${lastHeader}`);
  const cellsWhileScrolled = await page.locator(`${LAB} td`).count();
  await shot('8-stress');

  g.step('performance: jump to the last cell, sort 50,000 rows');
  await page.evaluate((grid) => {
    const scroller = document.querySelector(`${grid} .grid__scroll`);
    scroller.scrollTop = 0;
    scroller.scrollLeft = 0;
  }, LAB);
  await page.waitForSelector(cell(0, 'name'));
  await page.click(cell(0, 'name'));
  const jumpStart = Date.now();
  await page.keyboard.press('Control+End');
  await page.waitForSelector(`${LAB} td[data-r="${STRESS.rows - 1}"].grid__cell--active`);
  const jump = Date.now() - jumpStart;
  await page.keyboard.press('Control+Home');
  await page.waitForSelector(`${cell(0, 'id')}.grid__cell--active`);
  if ((await page.evaluate((grid) => document.querySelector(`${grid} .grid__scroll`).scrollLeft, LAB)) !== 0) throw new Error('Ctrl+Home did not bring the columns back to their start');
  const sortStart = Date.now();
  await page.click(`${header('name')} .grid__title`);
  await page.click(`${header('name')} .grid__title`);
  await page.waitForSelector(`${header('name')}[aria-sort="descending"]`);
  await toTop();
  await page.waitForFunction((selector) => document.querySelector(selector)?.textContent?.trim() === 'Item 50000', cell(0, 'name'));
  const sort = Date.now() - sortStart;

  const round = (value) => Math.round(value * 10) / 10;
  const numbers = {
    rows: STRESS.rows, columns: STRESS.cols, renderMs: round(render), rowsDrawn: drawnRows, cellsDrawn: cells, cellsDrawnScrolled: cellsWhileScrolled,
    verticalFrameMs: { median: round(vertical.median), p95: round(vertical.p95), max: round(vertical.max) },
    horizontalFrameMs: { median: round(horizontal.median), p95: round(horizontal.p95), max: round(horizontal.max) },
    jumpToLastCellMs: jump, sortTwiceMs: sort,
  };
  console.log(`smoke:grid: performance ${JSON.stringify(numbers)}`);
  const slow = [];
  if (render > LIMITS.renderMs) slow.push(`render ${round(render)} ms > ${LIMITS.renderMs}`);
  if (Math.max(cells, cellsWhileScrolled) > LIMITS.cells) slow.push(`${Math.max(cells, cellsWhileScrolled)} cells drawn > ${LIMITS.cells}`);
  for (const [name, frames] of [['vertical', vertical], ['horizontal', horizontal]]) {
    if (frames.median > LIMITS.frameMedianMs) slow.push(`${name} scroll median frame ${round(frames.median)} ms > ${LIMITS.frameMedianMs}`);
    if (frames.p95 > LIMITS.frameP95Ms) slow.push(`${name} scroll p95 frame ${round(frames.p95)} ms > ${LIMITS.frameP95Ms}`);
  }
  if (jump > LIMITS.jumpMs) slow.push(`jump to the last cell ${jump} ms > ${LIMITS.jumpMs}`);
  if (sort > LIMITS.sortMs) slow.push(`sort ${sort} ms > ${LIMITS.sortMs}`);
  if (slow.length > 0) throw new Error(`too slow: ${slow.join('; ')}`);
}
