// Saving an activity from its form: the three-date arbitration (R-SCH-25..27) through the store of a Tracker workspace.
import { beforeEach, describe, expect, it } from 'vitest';
import { saveItemForm } from '../../../src/application/work/item-form';
import { trackerFixture, type TrackerFixture } from './support';

let f: TrackerFixture;
beforeEach(async () => {
  f = await trackerFixture();
  f.ws.store.tx({ label: 'setup' }, (w) => w.update('activityType', f.partTypes[0]!.id, { defaultLeadTime: 10, taskTemplate: null }));
});
const base = () => ({ project: f.project.id, transition: f.x1.id, type: f.partTypes[0]!.id });

describe('the activity form (F-SCH-12, F-SCH-13, R-SCH-27)', () => {
  it('R-SCH-27 a start and an end typed give the lead time; a start alone gives the end; a start after the end is refused', () => {
    const both = saveItemForm(f.services, { values: { ...base(), startDate: '2027-03-01', forecastedCompletionDate: '2027-03-21' }, typed: { start: true, end: true } });
    expect(both.ok && [both.value.leadTime, both.value.startDate, both.value.forecastedCompletionDate]).toEqual([20, '2027-03-01', '2027-03-21']);
    const alone = saveItemForm(f.services, { values: { ...base(), transition: f.x2.id, startDate: '2027-03-01' }, typed: { start: true } });
    // R-SCH-95: in a creation a lead time left empty inherits the default of the type, copied (R-SCH-87).
    expect(alone.ok && [alone.value.leadTime ?? null, alone.value.forecastedCompletionDate, alone.value.startDate]).toEqual([10, '2027-03-11', '2027-03-01']);
    const late = saveItemForm(f.services, { id: both.ok ? both.value.id : '', values: { startDate: '2027-04-01', forecastedCompletionDate: '2027-03-21' }, typed: { start: true } });
    expect(!late.ok && late.refusal.message).toBe('Start Date must be on or before the Forecasted Completion Date.');
  });

  it('R-SCH-26, R-SCH-27 an end typed alone keeps the start shown: the lead time follows; one history entry per save', () => {
    const made = saveItemForm(f.services, { values: { ...base(), forecastedCompletionDate: '2027-03-21' }, typed: { end: true } });
    expect(made.ok && [made.value.leadTime ?? null, made.value.startDate]).toEqual([10, '2027-03-11']);
    const entries = f.ws.store.exportHistory().undo.length;
    const moved = saveItemForm(f.services, { id: made.ok ? made.value.id : '', values: { forecastedCompletionDate: '2027-03-31' }, typed: { end: true } });
    expect(moved.ok && [moved.value.leadTime, moved.value.startDate, moved.value.forecastedCompletionDate]).toEqual([20, '2027-03-11', '2027-03-31']);
    expect(f.ws.store.exportHistory().undo.length).toBe(entries + 1);
  });
});

describe('the wording of the Tracker (pack labels)', () => {
  it('R-SCH-86 a refusal of the engine reads with the exact words of the Tracker, by variant of level', async () => {
    const { createI18n, refusalText } = await import('../../../src/application/i18n/i18n');
    const { WORK_TEXTS } = await import('../../../src/application/work/texts');
    const i18n = (locale: 'fr' | 'en') => createI18n({ locale, labels: () => f.ws.config.pack().labels, extra: WORK_TEXTS });
    const wrong = saveItemForm(f.services, { values: { project: f.project.id, type: f.partTypes[0]!.id }, typed: {} });
    expect(!wrong.ok && refusalText(i18n('en'), wrong.refusal)).toBe(`Validation failed: '${f.partTypes[0]!.name}' is a part step. Create it on the PN Level Schedule, on the row of the part it belongs to.`);
    // The pack is in English: its wording wins in French too; a text the pack does not give is translated.
    expect(!wrong.ok && refusalText(i18n('fr'), wrong.refusal)).toContain('is a part step');
    expect(refusalText(i18n('fr'), { code: 'WORK_NOTHING_TO_DO', message: 'Nothing to change.' })).toBe('Rien à changer.');
  });
});

describe('the same engine on the generic pack', () => {
  it('R-SCH-12 a person of the generic pack needs an e-mail address that reads as one; tasks nest without a catalogue of types', async () => {
    const { genericFixture } = await import('./support');
    const g = await genericFixture();
    const bad = g.ws.store.tryTx({ label: 'person' }, (w) => w.insert('person', { name: 'Ana', email: 'not an address' }));
    expect(!bad.ok && bad.refusal.code).toBe('WORK_EMAIL');
    expect(g.ws.store.tryTx({ label: 'person' }, (w) => w.insert('person', { name: 'Ana', email: 'ana@example.org' })).ok).toBe(true);
    const made = saveItemForm(g.services, { values: { project: g.project.id, title: 'Fondations', due: '2027-03-01' }, typed: { end: true } });
    expect(made.ok && made.value.due).toBe('2027-03-01');
    const { projectLines } = await import('../../../src/application/work/queries');
    expect(projectLines(g.services, g.project.id)[0]!.items.map((view) => [view.label, view.state])).toEqual([['Chantier - Fondations', 'onTime']]);
  });
});
