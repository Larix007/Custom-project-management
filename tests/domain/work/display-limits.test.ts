// C-SCH-44: the limits that cut a long message - the created lines of a template report, the parts named in a
// note of level change, the places named in a refusal of role scope.
import { describe, expect, it } from 'vitest';
import { MAX_NAMED_LINES, namedLines } from '../../../src/domain/work/off-level';
import { scopeRefusal } from '../../../src/domain/work/people';
import { sayOf } from '../../../src/application/work/say';
import { TEMPLATE_APPLY_TEXTS } from '../../../src/domain/work/template-texts';
import { MAX_REPORT_LINES, reportText } from '../../../src/domain/work/templates';

const say = sayOf({ config: { pack: () => ({ labels: {} }) } as never }, TEMPLATE_APPLY_TEXTS);

describe('the limits of what a message shows', () => {
  it('C-SCH-44 the report of a Phase Template names 60 created lines, then "... and N more."', () => {
    const base = { template: 'eSync', target: 'project P-1', created: 75, subItems: 0, waiting: 0, notes: [], lineNoun: 'line' };
    const created = Array.from({ length: 75 }, (_, index) => `P-1 / ${1000 + index}: Kickoff`);
    const lines = reportText({ ...base, createdLines: created }, say).split('\n');
    const from = lines.indexOf('Created:');
    expect(MAX_REPORT_LINES).toBe(60);
    expect(lines.slice(from + 1, from + 62)).toEqual([...created.slice(0, 60).map((line) => `- ${line}`), '- ... and 15 more.']);
    // Sixty lines exactly are all named.
    const exact = reportText({ ...base, createdLines: created.slice(0, 60) }, say);
    expect(exact).toContain(`- ${created[59]}`);
    expect(exact).not.toContain('more.');
  });

  it('C-SCH-44 a note of level change names 8 parts, a refusal of role scope 5 places', () => {
    expect(MAX_NAMED_LINES).toBe(8);
    expect(namedLines(['1', '2', '3', '4', '5', '6', '7', '8', '9'])).toBe('1, 2, 3, 4, 5, 6, 7, 8, ...');
    expect(namedLines(['1', '2'])).toBe('1, 2');
    const places = Array.from({ length: 7 }, (_, index) => ({ label: `P-${index + 1}`, deleted: false }));
    const refusal = scopeRefusal('PM', 'Project', 'assignment', places)!;
    expect(String(refusal.params?.places).split('\n')).toEqual(['- P-1', '- P-2', '- P-3', '- P-4', '- P-5', '- and 2 more']);
  });
});
