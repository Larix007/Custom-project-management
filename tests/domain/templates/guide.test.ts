// Port of the template parts of tests/Tst_GuideLevels.bas: the cells, the
// preview of a project and the report of "create for all", in the words of
// the Tracker pack (the VBA is the oracle).
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/application/i18n/i18n';
import { TEMPLATE_TEXTS } from '../../../src/application/templates/texts';
import { allDetails, allEnabled, allQuestion, allReport, allSummary, applySummary, countText, itemsCell, previewText, proposedName, readGuideOptions, templateCell, type AllResult, type Say } from '../../../src/domain/templates/guide';
import { trackerPack } from '../../../src/packs/tracker';

const i18n = createI18n({ locale: 'en', labels: () => trackerPack.labels, extra: TEMPLATE_TEXTS });
const say: Say = (key, params) => i18n.t(key, params as Record<string, string | number>);
const done = (project: string, created: number, template: string, givenNow = false, skipped = false): AllResult => ({ project, done: true, created, template, givenNow, skipped, message: '' });

describe('the sentences of the generation templates (R-CFG-42)', () => {
  it('R-CFG-42, C-CFG-19 the cells: the template followed, the one proposed, none; what is there', () => {
    expect([templateCell('eSync', 'eSync', say), templateCell('', 'eSync', say), templateCell('', '', say)]).toEqual(['eSync', 'eSync (proposed)', '(none)']);
    expect([itemsCell(0, say), itemsCell(12, say)]).toEqual(['to create', '12 created']);
    expect([countText(1, 1, say), countText(31, 0, say)]).toEqual(['1 activity, 1 task', '31 activities, 0 tasks']);
    expect(readGuideOptions(trackerPack.features.templateGuide).proposedName).toBe('eSync');
    expect(readGuideOptions(undefined).proposedName).toBeUndefined();
  });

  it('R-CFG-42 the preview of a project: a heading, the project, a line per line of the project', () => {
    const text = previewText({
      project: 'P-1', template: 'eSync', proposed: false, root: { items: 1, subItems: 2 },
      lines: [
        { label: '4471-201', subset: 'CR', closed: false, counts: { items: 2, subItems: 4 } },
        { label: '4471-305', subset: '', closed: false, counts: { items: 1, subItems: 3 } },
        { label: '4471-400', subset: 'QS', closed: true, counts: { items: 0, subItems: 0 } },
      ],
    }, say);
    expect(text.split('\n')).toEqual([
      'What P-1 receives from eSync:',
      'Project activities: 1 activity, 2 tasks',
      '4471-201 \u00B7 CR: 2 activities, 4 tasks',
      '4471-305 \u00B7 no Substantiation Type: common activities only (1 activity, 3 tasks)',
      '4471-400 \u00B7 QS: closed, receives nothing',
    ]);
    const proposed = previewText({ project: 'P-2', template: 'eSync', proposed: true, root: { items: 1, subItems: 2 }, lines: [] }, say);
    expect(proposed).toContain('(proposed: it has no Phase Template yet)');
    expect(proposed).toContain('No PN Level in this project yet.');
    expect(previewText({ project: 'P-3', template: '', proposed: true, root: { items: 0, subItems: 0 }, lines: [] }, say)).toContain('Change templates...');
  });

  it('R-CFG-42 the summary of one application says what was given, created, and that nothing existing changed', () => {
    expect(applySummary('P-1', 'eSync', true, 3, say)).toBe('P-1 had no Phase Template: it now follows eSync.\nP-1: 3 activities created from eSync. Existing activities were not changed.');
    expect(applySummary('P-1', 'eSync', false, 1, say)).toBe('P-1: 1 activity created from eSync. Existing activities were not changed.');
    expect(applySummary('P-1', 'eSync', false, 0, say)).toContain('nothing was missing');
  });

  it('R-CFG-42 "create for all": offered from two open projects, one question, its details', () => {
    expect([allEnabled(0), allEnabled(1), allEnabled(2)]).toEqual([false, false, true]);
    expect(allQuestion(3, 0, say)).toBe('Create the activities of all 3 projects?');
    expect(allQuestion(3, 1, say)).toBe('Create the activities of all 3 open projects?');
    const details = allDetails(2, 'eSync', 0, say);
    expect(details).toContain('- A project without a Phase template is given eSync first (2 projects here).');
    expect(details).toContain('- An activity you deleted comes back if the Phase template has it.');
    expect(allDetails(0, 'eSync', 0, say)).not.toContain('without a Phase template');
    expect(allDetails(1, '', 0, say)).toContain('is left out');
    expect(allDetails(0, 'eSync', 1, say)).toContain('- 1 project is completed or cancelled: left out');
  });

  it('R-CFG-42 ONE report: the totals first, a line per project, a refusal by its first line only', () => {
    const results: AllResult[] = [done('P-1', 14, 'eSync', true), done('P-2', 0, 'Std'), { project: 'P-3', done: false, created: 0, template: '', givenNow: false, skipped: false, message: 'P-3 has no Phase Template.\n\nChoose one.' }];
    const text = allReport(results, say);
    expect(text.startsWith('3 projects: 14 activities created in 1 project; 1 project had nothing missing; 1 project refused.')).toBe(true);
    expect(text).toContain('- P-1: 14 activities created from eSync. It had no Phase template: it now follows eSync.');
    expect(text).toContain('- P-2: nothing was missing.');
    expect(text).toContain('- P-3: refused, nothing changed: P-3 has no Phase Template.\n');
    expect(text).not.toContain('Choose one.');
    expect(text.endsWith('Existing activities were not changed.')).toBe(true);
    expect(allSummary(results, say)).toBe('All 3 projects: 14 activities created in 1 project; 1 project had nothing missing; 1 project refused (P-3). Existing activities were not changed.');
    const skipped = [done('P-7', 0, 'Std', false, true), done('P-8', 2, 'Std', false, true)];
    expect(allReport(skipped, say)).toContain('- P-7: nothing created. Some activities were skipped or adjusted: Create for P-7 for the details.');
    expect(allReport(skipped, say)).toContain('- P-8: 2 activities created from Std. Some activities were skipped');
    expect(allSummary(skipped, say)).toContain('2 activities created in 1 project; 1 project with activities skipped, nothing created.');
  });

  it('R-CFG-30 the name proposed to a new template is free', () => {
    expect([proposedName([], 'New Phase Template'), proposedName(['new phase template'], 'New Phase Template'), proposedName(['A (copy)', 'A (copy) (2)'], 'A (copy)')]).toEqual(['New Phase Template', 'New Phase Template (2)', 'A (copy) (3)']);
  });
});
