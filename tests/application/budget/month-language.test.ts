// A month a message names is in the language of the interface, and so is the
// reason a refusal carries inside its sentence ("mars 2027 : <why>").
import { describe, expect, it } from 'vitest';
import { monthNames } from '../../../src/application/budget/context';
import { BUDGET_TEXTS } from '../../../src/application/budget/texts';
import { createI18n, refusalText } from '../../../src/application/i18n/i18n';
import { linesOfEntries, monthWrite } from '../../../src/domain/budget/manual';
import { monthLabel } from '../../../src/domain/budget/periods';

const fr = createI18n({ locale: 'fr', extra: BUDGET_TEXTS });

describe('the months of the budget messages, in the language of the interface', () => {
  it('R-BUD-44 a value refused in the month window names its month and its reason in French', () => {
    const names = monthNames({ i18n: fr });
    const read = linesOfEntries([{ month: '2027-02' as never, text: '-5' }], false, names);
    expect(refusalText(fr, read.refusal!)).toMatch(/^févr\. 2027 : /);
    expect(refusalText(fr, read.refusal!)).not.toContain('negative');
    const written = monthWrite([], '2027-02' as never, '-5', names);
    expect('refusal' in written && refusalText(fr, written.refusal)).toBe(refusalText(fr, read.refusal!));
    expect(monthLabel('2027-08' as never, names)).toBe('août 2027');
  });
});
