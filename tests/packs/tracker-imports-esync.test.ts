// "eSync" is not a synchronisation: it is the delivered Phase Template of the
// Tracker and the state its data updates lead to. A new workspace of the
// Tracker pack holds that state from its seeds; an older tracker is corrected
// by the pack update of the delivered names. Expected values: the inventory
// (C-IMP-40..47), itself read from Dom_ESync / Dom_ESyncList and Tst_ESyncList.
import { beforeAll, describe, expect, it } from 'vitest';
import { runPackUpdates } from '../../src/application/config/updates';
import { trackerPack } from '../../src/packs/tracker';
import { esyncItems, typeRenames } from '../../src/packs/tracker/seeds';
import { ESYNC_TUPLES } from '../../src/packs/tracker/seeds/esync.data';
import { withDefaultPredecessors } from '../../src/packs/tracker/seeds/esync';
import { trackerFixture, type TrackerFixture } from '../application/work/support';

let f: TrackerFixture;
beforeAll(async () => { f = await trackerFixture(); });
const all = (entity: string) => f.ws.store.table(entity).all();
const type = (code: string) => f.ws.store.table('activityType').get(code)!;
/** The lines of the template as the application resolves them: "code (lead; predecessors)". */
const lines = (variant: string): string[] => withDefaultPredecessors(ESYNC_TUPLES)
  .filter((row) => row.substantiationTypes.join('; ') === variant)
  .map((row) => `${row.code} (${row.leadTime ?? 'default'}; ${row.predecessors.join(';')})`);
const FOURTEEN = ['KCC', 'SXS', 'TF', 'OJQC', 'OJFC', 'SPT', 'FTAB', 'ETAB', 'PETAB', '3DOWTC', 'PTC', 'WC', 'ABETITC', 'FPV'].map((code) => `SUBSTANTIATION_${code}`);

describe('eSync: the delivered Phase Template', () => {
  it('F-IMP-25 delivers one Phase Template named eSync, with its 55 lines stored as items of the template (R-IMP-69)', () => {
    expect(all('phaseTemplate').map((rec) => [rec.id, rec.name])).toEqual([['PTPL-01', 'eSync']]);
    const items = all('phaseTemplateItem').filter((rec) => rec.template === 'PTPL-01');
    expect(items).toHaveLength(55);
    expect(items.filter((rec) => (rec.substantiationTypes as string[]).length === 0)).toHaveLength(11);
    expect(items.filter((rec) => (rec.substantiationTypes as string[]).join(';') === 'CR')).toHaveLength(26);
    expect(items.filter((rec) => (rec.substantiationTypes as string[]).join(';') === 'CRAM;MD-CRAM')).toHaveLength(10);
    expect(items.filter((rec) => (rec.substantiationTypes as string[]).join(';') === 'QS')).toHaveLength(8);
  });

  it('C-IMP-40 lists the eleven common lines of the project, with their lead times and predecessors', () => {
    expect(lines('')).toEqual([
      'INIT_SOURCE_SELECTION (default; )', 'INIT_QUOTE_RECEIVED (default; INIT_SOURCE_SELECTION)', 'INIT_TRANSITION_REQUEST (1; INIT_QUOTE_RECEIVED)',
      'LAUNCH_PRE_GATE_A (30; INIT_TRANSITION_REQUEST)', 'LAUNCH_ECE (20; LAUNCH_PRE_GATE_A)', 'LAUNCH_MAM (60; LAUNCH_PRE_GATE_A)', 'LAUNCH_BC (30; LAUNCH_ECE;LAUNCH_MAM)',
      'LAUNCH_ECAR (30; LAUNCH_BC)', 'LAUNCH_GATE_A (20; LAUNCH_ECAR)', 'LAUNCH_CRAM_CR_APPRO (25; LAUNCH_GATE_A)', 'LAUNCH_GATE_B (15; LAUNCH_GATE_A)',
    ]);
  });

  it('C-IMP-41 lists the variant CR: 26 lines, the fourteen checks of one day after DEV_DVP and DEV_HPOD, DVPM after them all', () => {
    expect(lines('CR')).toEqual([
      'DEV_NRE (default; LAUNCH_GATE_B)', 'DEV_DVP (60; LAUNCH_CRAM_CR_APPRO)', 'DEV_RM_ALLOC (1; LAUNCH_GATE_B)', 'DEV_SHD (120; DEV_DVP)', 'DEV_PPAP (30; DEV_SHD)', 'DEV_HPOD (10; DEV_PPAP)',
      'SUBSTANTIATION_FAIR_VALIDATION (120; DEV_DVP;DEV_HPOD)', ...FOURTEEN.map((code) => `${code} (1; DEV_DVP;DEV_HPOD)`),
      `DEV_DVPM (20; SUBSTANTIATION_FAIR_VALIDATION;${FOURTEEN.join(';')})`, 'TAKEOVER_CHO (60; DEV_DVPM)', 'TAKEOVER_PPAPIA (30; TAKEOVER_CHO)', 'TAKEOVER_GCA (20; TAKEOVER_PPAPIA)', 'TAKEOVER_SAPPC (10; TAKEOVER_GCA)',
    ]);
  });

  it('C-IMP-42 lists the variant CRAM; MD-CRAM', () => {
    expect(lines('CRAM; MD-CRAM')).toEqual([
      'DEV_RM_ALLOC (1; LAUNCH_GATE_B)', 'DEV_SHD (120; LAUNCH_CRAM_CR_APPRO)', 'DEV_PPAP (30; DEV_SHD)', 'DEV_HPOD (10; DEV_PPAP)', 'SUBSTANTIATION_FAIR_VALIDATION (120; DEV_HPOD)',
      'SUBSTANTIATION_SXS (1; SUBSTANTIATION_FAIR_VALIDATION)', 'TAKEOVER_CHO (60; SUBSTANTIATION_SXS)', 'TAKEOVER_PPAPIA (30; TAKEOVER_CHO)', 'TAKEOVER_GCA (20; TAKEOVER_PPAPIA)', 'TAKEOVER_SAPPC (10; TAKEOVER_GCA)',
    ]);
  });

  it('C-IMP-43 lists the variant QS, which ends with the Buyer Checklist', () => {
    expect(lines('QS')).toEqual([
      'DEV_RM_ALLOC (1; LAUNCH_GATE_B)', 'DEV_SHD (120; LAUNCH_CRAM_CR_APPRO)', 'DEV_PPAP (30; DEV_SHD)', 'DEV_HPOD (10; DEV_PPAP)', 'TAKEOVER_CHO (60; DEV_HPOD)',
      'TAKEOVER_PPAPIA (30; TAKEOVER_CHO)', 'PGC_BUYER_CHECKLIST (20; TAKEOVER_PPAPIA)', 'TAKEOVER_SAPPC (10; PGC_BUYER_CHECKLIST)',
    ]);
  });

  it('R-IMP-70 gives a line without predecessor the line before it in its variant, else the last common line; the first common line is the root', () => {
    const rows = withDefaultPredecessors([['A', null, '', ''], ['B', 5, '', ''], ['X', null, '', 'CR'], ['Y', null, '', 'CR'], ['Z', null, '', 'QS'], ['C', null, 'A', ''], ['W', null, '', 'qs']]);
    expect(rows.map((row) => [row.code, row.predecessors.join(';')])).toEqual([['A', ''], ['B', 'A'], ['X', 'B'], ['Y', 'X'], ['Z', 'B'], ['C', 'A'], ['W', 'Z']]);
  });

  it('R-IMP-71 stores a lead time or predecessors equal to those of the type as empty, so that the current default of the type applies', () => {
    const stored = new Map(esyncItems.filter((item) => item.substantiationTypes.length === 0).map((item) => [item.code, item]));
    // INIT_TRANSITION_REQUEST: 1 day in the template; the type has another default, so the 1 is stored.
    expect(stored.get('INIT_TRANSITION_REQUEST')!.leadTime).toBe(1);
    for (const item of esyncItems) {
      const own = type(item.code);
      if (item.leadTime !== null) expect(item.leadTime).not.toBe(own.defaultLeadTime);
      if (item.predecessors.length > 0) expect(item.predecessors).not.toEqual(own.predecessors);
    }
    // Every line names a type of the catalogue; a line of a variant names a type of the PN Level.
    expect(esyncItems.every((item) => type(item.code) !== undefined)).toBe(true);
    expect(esyncItems.filter((item) => item.substantiationTypes.length > 0).every((item) => type(item.code).level === 'TRANSITION')).toBe(true);
  });
});

describe('eSync: the state the data updates lead to', () => {
  it('R-IMP-72 holds the template and every type it names from the start: nothing is missing in a new workspace (F-IMP-26)', () => {
    const codes = new Set(all('activityType').map((rec) => rec.id));
    expect(ESYNC_TUPLES.filter(([code]) => !codes.has(code))).toEqual([]);
    expect(all('activityType')).toHaveLength(76);
  });

  it('R-IMP-73 leaves no type in the stage S03: the five types it held are in S02 (C-IMP-46)', () => {
    expect(['LAUNCH_LINK_CR', 'LAUNCH_CRAM_CR_APPRO', 'LAUNCH_5012_APPROVAL', 'LAUNCH_GATE_B', 'GB_EUS'].map((code) => type(code).stage)).toEqual(['S02', 'S02', 'S02', 'S02', 'S02']);
    expect(all('activityType').filter((rec) => rec.stage === 'S03')).toEqual([]);
    expect(all('stage').some((rec) => rec.id === 'S03')).toBe(false);
  });

  it('R-IMP-74 gives every type a stage that exists', () => {
    const stages = new Set(all('stage').map((rec) => rec.id));
    expect(all('activityType').filter((rec) => !stages.has(String(rec.stage))).map((rec) => rec.id)).toEqual([]);
  });

  it('R-IMP-75 renames the eleven types of the revised list by their code, in a tracker that still holds the delivered names (C-IMP-44)', () => {
    expect(typeRenames.map((rename) => `${rename.code} "${rename.from}" -> "${rename.to}"`)).toEqual([
      'INIT_SOURCE_SELECTION "Source Selection" -> "Source Selected"', 'INIT_TRANSITION_REQUEST "Transition Project Request" -> "Transition project request"',
      'LAUNCH_ECE "ECE - Engineering Cost Estimate" -> "ECE- Engineering Cost Estimate"', 'LAUNCH_GATE_B "NNPO Placed" -> "Gate B Completion (NNPO Placed)"',
      'DEV_PPAP "PPAP Interim B Development" -> "PPAP Interim B Completion"', 'DEV_HPOD "Hardware Promise on Dock" -> "Hardware Promise on dock"',
      'SUBSTANTIATION_SXS "Side By Side" -> "Side by Side"', 'SUBSTANTIATION_TF "Trial Fit" -> "Trial fit"', 'SUBSTANTIATION_ABETITC "A/B/E&Ti Test/Check" -> "A/B E&Ti Test/Check"',
      'DEV_DVPM "DVPM Completion" -> "DVPM Approval"', 'TAKEOVER_PPAPIA "PPAP Interim A or Full Completion" -> "PPAP Interim A or full Completion"',
    ]);
    // A new workspace already carries the new names; the update of the pack corrects only a name still as delivered.
    for (const rename of typeRenames) expect(type(rename.code).name).toBe(rename.to);
    const update = trackerPack.updates!.find((one) => one.number === 1)!;
    const ops = update.ops.filter((op) => op.op === 'fixDelivered' && op.entity === 'activityType');
    expect(ops).toHaveLength(11);
    expect(ops[0]).toMatchObject({ match: { id: 'INIT_SOURCE_SELECTION' }, field: 'name', from: ['Source Selection'], to: 'Source Selected' });
  });

  it('R-IMP-75, R-APP-58 (Set_ESyncUpdate.RenameTypes) a name typed in another case is renamed, a name the team gave is kept', async () => {
    const { ws } = await trackerFixture();
    const names = (code: string) => ws.store.table('activityType').get(code)!.name;
    ws.store.tx({ label: 'an older tracker' }, (w) => {
      for (const rename of typeRenames) w.update('activityType', rename.code, { name: rename.from });
      w.update('activityType', 'LAUNCH_GATE_B', { name: 'nnpo placed' });
      w.update('activityType', 'DEV_PPAP', { name: 'Our PPAP' });
    });
    const report = runPackUpdates({ store: ws.store, pack: ws.config.pack(), settings: ws.settings, name: (key, fallback, params) => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback) }, { fromZero: true });
    expect(report.failed?.number).not.toBe(1);
    expect(names('LAUNCH_GATE_B')).toBe('Gate B Completion (NNPO Placed)');
    expect(names('DEV_PPAP')).toBe('Our PPAP');
    expect(report.kept).toContain('activity type Our PPAP kept (named by the team)');
    expect(report.labels.find((label) => label.includes('renamed as in'))).toMatch(/^\d+ activity type\(s\) renamed as in the eSync list$/);
    expect(report.summary).toMatch(/^Tracker data updated: /);
  });

  it('R-IMP-75 a rename whose new name is that of another type leaves that type and goes on', async () => {
    const { ws } = await trackerFixture();
    ws.store.tx({ label: 'an older tracker' }, (w) => {
      for (const rename of typeRenames) w.update('activityType', rename.code, { name: rename.from });
      w.insert('activityType', { name: 'GATE B COMPLETION (NNPO placed)', id: 'TEAM_GATE' });
    });
    const report = runPackUpdates({ store: ws.store, pack: ws.config.pack(), settings: ws.settings, name: (key, fallback, params) => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback) }, { fromZero: true });
    expect(report.refused).toEqual(['activity type NNPO Placed not renamed (the name is that of the type GATE B COMPLETION (NNPO placed))']);
    expect(report.labels).toContain('10 activity type(s) renamed as in the eSync list');
    expect(ws.store.table('activityType').get('DEV_DVPM')!.name).toBe('DVPM Approval');
  });

  it('R-IMP-76 holds the two new types of the revised list, and R-IMP-77 the two types moved to the level of the project (C-IMP-45)', () => {
    expect(type('INIT_QUOTE_RECEIVED')).toMatchObject({ level: 'PROJECT', isActive: true });
    expect(type('DEV_NRE')).toMatchObject({ level: 'TRANSITION', isActive: true });
    expect(['LAUNCH_CRAM_CR_APPRO', 'LAUNCH_GATE_B'].map((code) => type(code).level)).toEqual(['PROJECT', 'PROJECT']);
    expect(f.ws.store.table('stage').get('S06')!.name).toBe('Project Take over');
    expect(trackerPack.updates![0]!.ops).toContainEqual({ op: 'fixDelivered', entity: 'stage', match: { id: 'S06' }, field: 'name', from: ['Production Take-Over'], to: 'Project Take over' });
  });

  it('R-IMP-78 delivers the seven Milestones of the template DEFAULT in their revised definition (C-IMP-47)', () => {
    const milestones = all('milestone').filter((rec) => rec.template === 'DEFAULT').sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder));
    expect(milestones.map((rec) => `${rec.sortOrder} ${rec.name} / ${rec.level} / ${rec.closingType ?? ''} / ${(rec.requiredTypes as string[]).join(';')}`)).toEqual([
      '1 Initiating / PROJECT / INIT_TRANSITION_REQUEST / INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION',
      '2 Pre-Gate A / PROJECT / LAUNCH_PRE_GATE_A / LAUNCH_PRE_GATE_A',
      '3 Gate A / PROJECT / LAUNCH_GATE_A / LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR',
      '4 Gate B / PROJECT / LAUNCH_GATE_B / LAUNCH_GATE_B',
      '5 Gate C / TRANSITION / TAKEOVER_GCA / TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA',
      '6 Post-Gate C - Transition Completed / TRANSITION / TAKEOVER_SAPPC / TAKEOVER_SAPPC',
      '7 Post-Gate C - Project Closing / PROJECT /  / ',
    ]);
  });

  it('R-IMP-79 leaves the last Milestone without Closing Activity nor required type: it is never done', () => {
    const last = all('milestone').find((rec) => rec.template === 'DEFAULT' && rec.sortOrder === 7)!;
    expect(last.closingType ?? '').toBe('');
    expect(last.requiredTypes).toEqual([]);
  });
});
