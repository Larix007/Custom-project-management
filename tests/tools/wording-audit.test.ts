// C-BUD-58: tools/wording-audit.mjs extracts the string literals of the VBA modules of a list and reports those the
// texts of the application do not carry; what has no counterpart on purpose is accepted with its reason.
import { afterEach, describe, expect, it } from 'vitest';
import { appText, audit, findModules, isWording, menuCaption, normalise, readAccepted, vbaLiterals, withConstants, wordingOf } from '../../tools/wording-audit.mjs';
import { createProject, putFile, removeProject } from './tmp-project.mjs';

const MODULE = [
  'Attribute VB_Name = "Bud_Demo"',
  'Private Const TITLE As String = "Delete Budget Line"   \' a comment with "quotes"',
  'Private Const KEYS As String = "a;b;c"',
  'Public Sub Run()',
  '    MsgBox "The amount \'" & typed & "\' is not a number.", vbExclamation, TITLE',
  '    MsgBox "She said ""Close the month"" first."',
  '    Perf.Mark "Bud: model"',
  '    AddItem "Budget|Add Entry...|Bud_AddEntry|W"',
  '    Note "Nothing here is carried at all."',
  'End Sub',
].join('\r\n');

let project = '';
afterEach(() => { if (project) removeProject(project); project = ''; });

describe('tools/wording-audit.mjs', () => {
  it('C-BUD-58 reads the string literals of a VBA module: doubled quotes, comments left out, the constant a literal initialises', () => {
    const literals = vbaLiterals(MODULE);
    expect(literals.map((literal) => literal.text)).toEqual([
      'Delete Budget Line', 'a;b;c', "The amount '", "' is not a number.", 'She said "Close the month" first.', 'Bud: model', 'Budget|Add Entry...|Bud_AddEntry|W', 'Nothing here is carried at all.',
    ]);
    expect(literals[0]).toMatchObject({ line: 2, constant: 'TITLE' });
    expect(wordingOf(MODULE, { constantsOnly: true }).map((literal) => literal.text)).toEqual(['Delete Budget Line']);
  });

  it('C-BUD-58 keeps what reads as wording: no key list, no single word, no trace of the performance log; a menu line is read by its caption', () => {
    expect(isWording('Delete Budget Line')).toBe(true);
    expect(isWording('a;b;c')).toBe(false);
    expect(isWording('Budget')).toBe(false);
    expect(isWording('Bud: model')).toBe(false);
    expect(isWording('Bmx_Menu rebuild')).toBe(false);
    expect(menuCaption('Budget|Add Entry...|Bud_AddEntry|W')).toBe('Add Entry...');
    expect(menuCaption('|Refresh Budget|Bmx_RefreshMatrix|')).toBe('Refresh Budget');
    expect(menuCaption('PROJECT|PART expected')).toBeNull();
    expect(normalise('  two   spaces\n here ')).toBe('two spaces here');
  });

  it('C-BUD-58 compares whole sentences: a VBA literal continued by "& _" is read as one, and a sentence a pack composes with a constant of its file reads with its words', () => {
    const source = ['Public Const REFUSAL As String = "The Budget is filtered: only an " & _', '    "ACTUAL amount can be entered. Set " & _', '    "Activity Types to all in Budget Filters... for the rest."',
      'MsgBox "Close " & monthName & _', '    " now?"'].join('\r\n');
    expect(vbaLiterals(source).map((literal) => [literal.line, literal.text])).toEqual([
      [1, 'The Budget is filtered: only an ACTUAL amount can be entered. Set Activity Types to all in Budget Filters... for the rest.'], [4, 'Close '], [5, ' now?'],
    ]);
    const pack = ["const FILTERS = 'Budget Filters...';", "const ALL = `Set Activity Types to all in ${FILTERS}`;", "export const labels = {", "  'lock': 'The Budget is filtered: only an ACTUAL amount can be entered. '", "    + `${ALL} for the rest.`,", '};'].join('\n');
    expect(withConstants(pack)).toContain('`Set Activity Types to all in Budget Filters... for the rest.`');
    expect(appText(pack)).toContain('The Budget is filtered: only an ACTUAL amount can be entered. Set Activity Types to all in Budget Filters... for the rest.');
  });

  it('C-BUD-58 reports the literals the application does not carry; a sentence cut by a value is found by its pieces, one cut over two source lines too', () => {
    project = createProject();
    putFile(project, 'tracker/features/budget/Bud_Demo.bas', MODULE);
    putFile(project, 'tracker/tests/Tst_Demo.bas', 'Sub T()\r\n  Check "This sentence of a test is never audited."\r\nEnd Sub');
    const modules = findModules(`${project}/tracker`, ['Bud_*', 'Tst_*']);
    expect(modules.map((module) => module.name)).toEqual(['Bud_Demo']);
    const corpus = appText([
      "'budget.deleteLine.title': 'Delete Budget Line',",
      "'refusal.NOT_NUMBER': \"The amount '{amount}' is not \"",
      "  + 'a number.',",
      "'budget.said': 'She said \"Close the month\" first.',",
      "'budget.menu.add': 'Add Entry...',",
    ].join('\n'));
    const [report] = audit(modules, corpus);
    expect(report).toMatchObject({ module: 'Bud_Demo', accepted: 0 });
    expect(report!.absent.map((literal) => [literal.line, literal.text])).toEqual([[9, 'Nothing here is carried at all.']]);
    // Accepted with its reason: one literal, or the whole module.
    putFile(project, 'accepted.json', JSON.stringify({ Bud_Demo: { 'Nothing here is carried at all.': 'only for the workbook' } }));
    expect(audit(modules, corpus, { accepted: readAccepted(`${project}/accepted.json`) })[0]).toMatchObject({ accepted: 1, absent: [] });
    expect(audit(modules, '', { accepted: { Bud_Demo: 'unreachable code' } })[0]!.absent).toEqual([]);
    expect(audit(modules, '')[0]!.absent.length).toBeGreaterThan(3);
  });
});
