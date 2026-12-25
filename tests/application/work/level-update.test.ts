// Tracker data update 8 as a pack update (Set_LevelUpdate; F-CFG-41,
// R-CFG-47, C-CFG-52, C-GAP-01): in a tracker that still holds CRAM/CR
// Approval and Gate B Completion on its PN Levels, they become project steps;
// the Milestones Gate B and Gate C still as delivered are revised.
import { describe, expect, it } from 'vitest';
import { runPackUpdates } from '../../../src/application/config/updates';
import { isDeleted } from '../../../src/domain/data/deleted';
import { trackerPack } from '../../../src/packs/tracker';
import { trackerFixture } from './support';

const FORMER_GATE_C = 'TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SUPPLIER_RM;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;SUBSTANTIATION_FAIR_SUB;SUBSTANTIATION_FAIR;SUBSTANTIATION_LRS_LAIR;SUBSTANTIATION_SXS;SUBSTANTIATION_SBS_APPRO;SUBSTANTIATION_KCC;SUBSTANTIATION_TF;SUBSTANTIATION_OJQC;SUBSTANTIATION_OJFC;SUBSTANTIATION_SPT;SUBSTANTIATION_FTAB;SUBSTANTIATION_ETAB;SUBSTANTIATION_PETAB;SUBSTANTIATION_3DOWTC;SUBSTANTIATION_PTC;SUBSTANTIATION_WC;SUBSTANTIATION_ABETITC;SUBSTANTIATION_FPV;SUBSTANTIATION_PRI;SUBSTANTIATION_FORM3;TAKEOVER_UPPAP_INTERIM;TAKEOVER_PPAPIA;DEV_DVPM;DEV_RISK_RELEASE'.split(';');
const TYPES = ['LAUNCH_CRAM_CR_APPRO', 'LAUNCH_GATE_B'];

/** A tracker as a workbook that predates the update left it: the two types and their activities on the PN Levels, the Milestones as first delivered. */
async function formerTracker() {
  const f = await trackerFixture();
  const store = f.ws.store;
  const known = new Set(store.table('activityType').all().map((type) => type.id));
  store.tx({ label: 'former workbook', command: 'archive.workbook' }, (w) => {
    for (const code of TYPES) w.update('activityType', code, { level: 'TRANSITION' });
    w.update('milestone', 'DEFAULT-05', { requiredTypes: FORMER_GATE_C.filter((code) => known.has(code)) });
  });
  const made = TYPES.flatMap((type) => [f.x1, f.x2].map((line, index) => f.activity({ transition: line.id, type, forecastedCompletionDate: `2027-0${index + 2}-15` })));
  // The procedure is installed with the work rules of the workspace: the updates find it without being handed it.
  const run = () => runPackUpdates({ store, pack: trackerPack, settings: f.ws.settings }, { fromZero: true });
  return { ...f, store, made, known, run };
}

describe('F-CFG-41, R-CFG-47, C-CFG-52: CRAM/CR Approval and Gate B Completion become project steps', () => {
  it('the delivered catalogue already has the two types at the project level: a new workspace has nothing to do', async () => {
    const f = await trackerFixture();
    expect(TYPES.map((code) => f.ws.store.table('activityType').get(code)?.level)).toEqual(['PROJECT', 'PROJECT']);
    expect(f.ws.store.getMeta('packUpdateDone')).toBe(2);
    expect(trackerPack.updates.map((update) => update.number)).toEqual([1, 2]);
  });

  it('the PN Level activities of the two types are deleted, ONE project activity per type is created at their latest date; a second run does nothing', async () => {
    const f = await formerTracker();
    const report = f.run();
    expect(report.failed, JSON.stringify(report.failed)).toBeUndefined();
    expect(report.done).toContain(2);
    expect(TYPES.map((code) => f.store.table('activityType').get(code)?.level)).toEqual(['PROJECT', 'PROJECT']);
    for (const type of TYPES) {
      const all = f.store.table('activity').find('type', type, { includeDeleted: true });
      const living = all.filter((rec) => !isDeleted(rec));
      expect(all.filter((rec) => isDeleted(rec)).map((rec) => rec.transition).sort()).toEqual([f.x1.id, f.x2.id].sort());
      expect(living).toHaveLength(1);
      expect([living[0]!.project, living[0]!.transition ?? '', living[0]!.forecastedCompletionDate]).toEqual([f.project.id, '', '2027-03-15']);
    }
    expect(report.labels.filter((label) => label.includes('is now a Project step'))).toHaveLength(2);
    const again = f.run();
    expect(again.labels.filter((label) => label.includes('step') || label.startsWith('WARNING'))).toEqual([]);
    expect(f.store.table('activity').all().filter((rec) => TYPES.includes(String(rec.type)))).toHaveLength(2);
  });

  it('R-CFG-47: a type that is inactive, or reserved to Substantiation Types by a Phase Template, is left on the PN Levels, and said', async () => {
    const f = await formerTracker();
    const template = f.store.table('phaseTemplate').all()[0]!;
    f.store.tx({ label: 'setup', command: 'archive.workbook' }, (w) => {
      w.update('activityType', 'LAUNCH_GATE_B', { isActive: false });
      // The item the template already holds for the type is reserved to one Substantiation Type.
      const held = w.table('phaseTemplateItem').find('type', 'LAUNCH_CRAM_CR_APPRO')[0];
      if (held) w.update('phaseTemplateItem', held.id, { substantiationTypes: ['REJECT'] });
      else w.insert('phaseTemplateItem', { template: template.id, type: 'LAUNCH_CRAM_CR_APPRO', substantiationTypes: ['REJECT'] });
    });
    const report = f.run();
    expect(report.failed, JSON.stringify(report.failed)).toBeUndefined();
    expect(TYPES.map((code) => f.store.table('activityType').get(code)?.level)).toEqual(['TRANSITION', 'TRANSITION']);
    expect(report.labels.filter((label) => label.includes('left on the'))).toHaveLength(2);
    expect(f.store.table('activity').all().filter((rec) => TYPES.includes(String(rec.type)))).toHaveLength(4);
  });

  it('C-GAP-01, R-CFG-47: the Milestone Gate C still as first delivered takes the revised list; one the team changed is left; Gate B closes with Gate B Completion while no Gate B Approval exists', async () => {
    const f = await formerTracker();
    f.store.tx({ label: 'former workbook', command: 'archive.workbook' }, (w) => {
      w.update('milestone', 'DEFAULT-04', { closingType: 'GB_GATE_B', requiredTypes: ['GB_GATE_B'] });
    });
    const report = f.run();
    expect(report.failed, JSON.stringify(report.failed)).toBeUndefined();
    const gateC = f.store.table('milestone').get('DEFAULT-05')!;
    // The whole former list is recognised only when this catalogue still holds every one of its types.
    if (FORMER_GATE_C.every((code) => f.known.has(code))) expect(gateC.requiredTypes).toEqual(['TAKEOVER_GCA', 'DEV_RM_ALLOC', 'DEV_SHD', 'DEV_PPAP', 'DEV_HPOD', 'DEV_DVP', 'TAKEOVER_PPAPIA']);
    const gateB = f.store.table('milestone').get('DEFAULT-04')!;
    expect([gateB.closingType, gateB.requiredTypes]).toEqual(['LAUNCH_GATE_B', ['LAUNCH_GATE_B']]);
    expect(report.labels).toContain('Milestone Gate B now closes with Gate B Completion (NNPO Placed)');
    // A Gate B Approval that exists keeps the Milestone as it is.
    const kept = await formerTracker();
    kept.store.tx({ label: 'former workbook', command: 'archive.workbook' }, (w) => { w.update('milestone', 'DEFAULT-04', { closingType: 'GB_GATE_B', requiredTypes: ['GB_GATE_B'] }); });
    kept.activity({ type: 'GB_GATE_B' });
    kept.run();
    expect(kept.store.table('milestone').get('DEFAULT-04')!.closingType).toBe('GB_GATE_B');
    // A list of required types the team changed is never rewritten.
    const own = await formerTracker();
    own.store.tx({ label: 'team', command: 'archive.workbook' }, (w) => { w.update('milestone', 'DEFAULT-05', { requiredTypes: ['TAKEOVER_GCA', 'DEV_PPAP'] }); });
    const told = own.run();
    expect(own.store.table('milestone').get('DEFAULT-05')!.requiredTypes).toEqual(['TAKEOVER_GCA', 'DEV_PPAP']);
    expect(told.kept.some((line) => line.includes('DEFAULT-05'))).toBe(true);
  });

  it('a pack update that names a procedure no feature installed waits for the next opening', async () => {
    const f = await formerTracker();
    const unknown = { ...trackerPack, updates: [...trackerPack.updates, { number: 3, description: 'x', ops: [{ op: 'custom' as const, handler: 'nobody.knows' }] }] };
    const report = runPackUpdates({ store: f.store, pack: unknown, settings: f.ws.settings });
    expect(report.failed?.number).toBe(3);
  });
});
