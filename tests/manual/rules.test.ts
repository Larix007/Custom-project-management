// The worked examples of the user manual of the Tracker v2 (inventory 01),
// replayed on the rules of this application with the figures the manual
// prints. The rules themselves are tested where they live; these tests hold
// the manual to account — a figure of the guide that stops being true fails
// here.
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../src/application/i18n/i18n';
import { createFromList } from '../../src/application/referentials/paste';
import { REFERENTIALS_TEXTS } from '../../src/application/referentials/texts';
import { weightedShares } from '../../src/domain/budget/spread';
import { readHelp } from '../../src/domain/help/topics';
import type { IsoDate } from '../../src/domain/util/dates';
import { readList } from '../../src/domain/referentials/paste';
import type { ReferentialOptions } from '../../src/domain/referentials/options';
import { makeUniqueCode, sameName, typeCodeFromName, TYPE_CODE_MAX_LENGTH } from '../../src/domain/util/text';
import { trackerPack } from '../../src/packs/tracker';
import { trackerFixture } from '../application/work/support';

const i18n = createI18n({ locale: 'en', labels: trackerPack.labels, extra: REFERENTIALS_TEXTS });
const labels = { key: 'Part Number', text: 'Part Description', noun: 'part' };
const say = (key: string, params?: Record<string, unknown>): string => i18n.t(key, { ...labels, ...params });
const profile = (trackerPack.features.referentials as ReferentialOptions).paste![0]!;
const D = (y: number, m: number, d: number): IsoDate => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as IsoDate;

describe('Paste a list... as the manual describes it', () => {
  it('reads one part per line, split at a tab, a ";" or the first "," (R-MAN-08, C-MAN-10)', () => {
    const read = readList(['5520-240\tSEAL, O-RING', '6101-007;HOUSING, FILTER', '30J1192-01,SHIELD-DIFFUSER,ASSY OF', '', '5520-241 SEAL'].join('\n'), profile, labels, say);
    // The number ends at the first separator; the description keeps its own commas.
    expect(read.lines).toEqual([
      { key: '5520-240', text: 'SEAL, O-RING' }, { key: '6101-007', text: 'HOUSING, FILTER' }, { key: '30J1192-01', text: 'SHIELD-DIFFUSER,ASSY OF' },
    ]);
    // A line that cannot be read is named with its line number.
    expect(read.refused).toHaveLength(1);
    expect(read.refused[0]!.startsWith('Line 5:')).toBe(true);
  });

  it('creates the new parts in one gesture; the parts already there are skipped and named (F-MAN-14)', async () => {
    const { ws } = await trackerFixture();
    const before = ws.store.undoStack().length;
    const done = createFromList(ws, 'part', '0332417130;Bracket\n7700-001;VALVE, CHECK\n7700-002,PIN', say);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.value.created).toHaveLength(2);
    expect(done.value.skipped).toEqual(['0332417130: already in the tracker.']);
    expect(ws.store.undoStack().length).toBe(before + 1);
  });
});

describe('the figures the manual prints', () => {
  it('Even spread from 15 January to 8 April: 1,000.00 gives 194.80, 355.23, 355.23 and 94.74 (R-MAN-156)', () => {
    // January counts 17 days of 31 (the start day included), February and March weigh 1, April 8 days of 30.
    const shares = weightedShares(100000, D(2027, 1, 15), D(2027, 4, 8));
    expect(shares).toEqual([19480, 35523, 35523, 9474]);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBe(100000);
    // From the first to the last day of the months: equal months; inside one month: everything on it.
    expect(weightedShares(90000, D(2027, 1, 1), D(2027, 3, 31))).toEqual([30000, 30000, 30000]);
    expect(weightedShares(100000, D(2027, 2, 3), D(2027, 2, 20))).toEqual([100000]);
    // The cents of the rounding go to the last month.
    expect(weightedShares(10000, D(2027, 1, 1), D(2027, 3, 31))).toEqual([3333, 3333, 3334]);
  });

  it('the code of a type comes from its name: "Pilot Run" gives PILOT_RUN, then _2, _3; CUSTOM_ is reserved (R-MAN-165)', () => {
    expect(typeCodeFromName('Pilot Run')).toBe('PILOT_RUN');
    expect(typeCodeFromName('Révision d’étape')).toBe('REVISION_D_ETAPE');
    expect(makeUniqueCode('PILOT_RUN', ['PILOT_RUN'])).toBe('PILOT_RUN_2');
    expect(makeUniqueCode('PILOT_RUN', ['pilot_run', 'PILOT_RUN_2'])).toBe('PILOT_RUN_3');
    expect(typeCodeFromName('Custom check')).toBe('TYPE_CUSTOM_CHECK');
    expect(TYPE_CODE_MAX_LENGTH).toBe(30);
    expect(typeCodeFromName('A very long name of an activity type that never ends').length).toBeLessThanOrEqual(30);
    // The name is unique in the whole catalogue, case and spaces aside.
    expect(sameName('Pilot  run', 'PILOT RUN')).toBe(true);
  });
});

describe('the guide of the application says what the manual says', () => {
  const guide = readHelp(trackerPack.features.help, 'en');
  const body = (id: string) => guide.topics.find((topic) => topic.id === id)!.body;

  it('prints the same figures as the rules: the Even spread, the code of a type, the weeks of the Agenda, the thresholds', () => {
    expect(body('budget')).toContain('1,000.00 from 15 January to 8 April gives 194.80, 355.23, 355.23 and 94.74');
    expect(body('reference-data')).toContain('*Pilot Run* gives `PILOT_RUN`');
    expect(body('reference-data')).toContain('76 are delivered in five stages');
    expect(body('agenda')).toContain('from 1 to 26, 4 by default');
    expect(body('variance')).toContain('**alert amount** (30,000 by default) *or* over the **alert % of forecast** (10 %)');
    expect(body('milestones')).toContain('*Due Soon* (within 28 days)');
    expect(body('documents')).toContain('28 are delivered');
  });
});
