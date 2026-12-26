// C-CFG-51: the caps that cut a long text, each checked against the constant of the VBA source that sets it -
// Dom_GuideSuppliers.MAX_LISTED (12), Dom_GuideDates.LEAD_NAMES_MAX (90), Dom_GuideTemplates.MAX_NAMED (3),
// Dom_GuideEce.MAX_FILES_NAMED (2), Dom_LevelConvert.MAX_NAMED_PARTS (8), Dom_LevelChange.MAX_COMMENTS (30000),
// Dom_Roles.PLACES_NAMED (5).
import { describe, expect, it } from 'vitest';
import { LEAD_NAMES_MAX, leadNames } from '../../../src/domain/guide/leads';
import { filesText, MAX_FILES_NAMED } from '../../../src/domain/imports/estimate-files';
import { allSummary, joinNames, MAX_NAMED_PROJECTS, type AllResult } from '../../../src/domain/templates/guide';
import { MAX_NAMED_LINES, namedLines } from '../../../src/domain/work/off-level';
import { scopeRefusal } from '../../../src/domain/work/people';
import { workFeature } from '../../../src/packs/tracker/features/work';

describe('C-CFG-51 the caps of the texts, one by one', () => {
  it('C-CFG-51 (Dom_GuideDates.LeadTypesText) the lead time of several types names them whole, as many as fit in 90 characters, one at least', () => {
    expect(LEAD_NAMES_MAX).toBe(90);
    expect(leadNames(['MAM Approval', 'eCAR Approval'])).toEqual({ listed: 'MAM Approval, eCAR Approval', more: 0 });
    // 29 + 2 + 29 + 2 + 28 = 90 characters fit; one more character does not.
    const [a, b, c] = ['A'.repeat(29), 'B'.repeat(29), 'C'.repeat(28)];
    expect(leadNames([a, b, c, 'D'])).toEqual({ listed: `${a}, ${b}, ${c}`, more: 1 });
    expect(leadNames([a, b, `${c}C`, 'D'])).toEqual({ listed: `${a}, ${b}`, more: 2 });
    // The first name is always shown, however long.
    expect(leadNames(['X'.repeat(120), 'Y'])).toEqual({ listed: 'X'.repeat(120), more: 1 });
    expect(leadNames([])).toEqual({ listed: '', more: 0 });
  });

  it('C-CFG-51 (Dom_GuideTemplates.MAX_NAMED) the summary of Create for all names 3 refused projects, then "..."', () => {
    expect(MAX_NAMED_PROJECTS).toBe(3);
    expect(joinNames(['P-1', 'P-2', 'P-3'])).toBe('P-1, P-2, P-3');
    expect(joinNames(['P-1', 'P-2', 'P-3', 'P-4', 'P-5'])).toBe('P-1, P-2, P-3, ...');
    const say = (key: string, params: Record<string, unknown> = {}): string => `${key}${Object.keys(params).length > 0 ? JSON.stringify(params) : ''}`;
    const refused: AllResult[] = ['P-1', 'P-2', 'P-3', 'P-4'].map((project) => ({ project, done: false, created: 0, skipped: false, template: '', givenNow: false, message: 'no' }));
    expect(allSummary(refused, say)).toContain('(P-1, P-2, P-3, ...)');
  });

  it('C-CFG-51 (Dom_GuideEce.MAX_FILES_NAMED, Dom_LevelConvert.MAX_NAMED_PARTS, Dom_Roles.PLACES_NAMED, Dom_LevelChange.MAX_COMMENTS) 2 ECE files, 8 parts of a merge, 5 places of a scope refusal, 30 000 characters of Comments', () => {
    expect(MAX_FILES_NAMED).toBe(2);
    expect(filesText(['a.xlsx', 'b.xlsx', 'c.xlsx', 'd.xlsx'])).toBe('a.xlsx, b.xlsx (+2 more)');
    expect(MAX_NAMED_LINES).toBe(8);
    expect(namedLines(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])).toBe('1, 2, 3, 4, 5, 6, 7, 8, ...');
    const places = Array.from({ length: 6 }, (_, index) => ({ label: `P-${index + 1}`, deleted: false }));
    expect(String(scopeRefusal('PM', 'Project', 'assignment', places)!.params?.places).split('\n')).toEqual(['- P-1', '- P-2', '- P-3', '- P-4', '- P-5', '- and 1 more']);
    expect((workFeature as { maxComments?: number }).maxComments).toBe(30000);
  });
});
