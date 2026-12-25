// R-SCH-136 (Sch_LevelFields.LookedUp): the read-only lines of the form of a
// PN Level are columns of the catalogue of its Schedule, looked up as the grid
// looks them up; an amount of the future sourcing line reads with the
// currency of that line.
import { describe, expect, it } from 'vitest';
import { MATRIX_TEXTS } from '../../../../src/application/matrix/texts';
import { fillTemplate } from '../../../../src/domain/util/text';
import { labels } from '../../../../src/packs/tracker/labels';
import type { App } from '../../../../src/ui/shell/app-model';
import { lineColumnLines } from '../../../../src/ui/views/matrix/form-part';
import { matrixFixture, type MatrixFixture } from '../../../application/matrix/support';

const texts: Record<string, string> = { ...MATRIX_TEXTS.en, ...labels };

function appOf(fx: MatrixFixture): App {
  return {
    ws: fx.ws,
    t: (key: string, params?: Record<string, unknown>) => fillTemplate(texts[key] ?? key, params),
    plugins: { fieldKinds: { get: () => undefined } },
    formats: () => ({ group: ',', decimal: '.', date: (iso: string) => iso, monthFirst: false, firstWeekday: 1 }),
    refLabel: (_field: unknown, id: string) => id,
  } as unknown as App;
}

const CODES = ['PART', 'PDESC', 'T.DEMAND', 'ASNAME', 'ASNO', 'FSNAME', 'FSNO', 'FSCTRY', 'T.UPRICE', 'T.TOOLING', 'T.RM'];

describe('the looked-up lines of the form of a PN Level (R-SCH-136)', () => {
  it('R-SCH-136 the part, its description and its demand of the current year; the first CURRENT and the first FUTURE supplier; the country, the price and the tooling of the future line with its currency ("12.5 USD"); its raw material', async () => {
    const fx = await matrixFixture();
    fx.ws.store.tx({ label: 'setup' }, (w) => {
      const s1 = w.insert('supplier', { number: '100200', name: 'Acme', country: 'Canada' });
      const s2 = w.insert('supplier', { number: '100300', name: 'Borg', country: 'Mexico' });
      const s3 = w.insert('supplier', { number: '100400', name: 'Cyan', country: 'Spain' });
      w.insert('sourcing', { transition: fx.x1.id, role: 'CURRENT', supplier: s1.id });
      w.insert('sourcing', { transition: fx.x1.id, role: 'CURRENT', supplier: s3.id });
      w.insert('sourcing', { transition: fx.x1.id, role: 'FUTURE', supplier: s2.id, unitCost: 1250, toolingCost: 9000000, currency: 'CAD', rawMaterial: 'Ti-6Al-4V' });
      w.insert('sourcing', { transition: fx.x1.id, role: 'FUTURE', supplier: s3.id, unitCost: 99900, currency: 'USD' });
      w.insert('partDemand', { part: fx.x1.part, year: 2026, quantity: 100 });
      w.insert('partDemand', { part: fx.x1.part, year: 2027, quantity: 480 });
    });
    const lines = lineColumnLines(appOf(fx), 'transition', fx.get('transition', fx.x1.id), CODES);
    expect(lines.map((line) => `${line.label} = ${line.value}`)).toEqual([
      'Part number = 0332417130',
      'PN Description = Bracket',
      'PN yearly demand = 480',
      'PN Current supplier name = Acme',
      'PN current supplier code = 100200',
      'PN future supplier name = Borg',
      'PN future Supplier code = 100300',
      'PN Supplier Country = Mexico',
      'Unit Price (future source) = 12.50 CAD',
      'Tooling cost = 90,000.00 CAD',
      'PN RM (To be review) = Ti-6Al-4V',
    ]);
  });

  it('R-SCH-136 a PN Level without a sourcing line or a demand shows the lines empty; an entity without a schedule has none', async () => {
    const fx = await matrixFixture();
    const lines = lineColumnLines(appOf(fx), 'transition', fx.get('transition', fx.x2.id), CODES);
    expect(lines.map((line) => line.value)).toEqual(['0332417131', 'Housing', '', '', '', '', '', '', '', '', '']);
    expect(lineColumnLines(appOf(fx), 'supplier', fx.get('transition', fx.x2.id), CODES)).toEqual([]);
  });
});
