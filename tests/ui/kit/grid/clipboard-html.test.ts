import { describe, expect, it } from 'vitest';
import { decodeEntities, escapeHtml, parseHtmlTable, readClipboard, toHtmlTable } from '../../../../src/ui/kit/grid/clipboard-html';

describe('the table a spreadsheet pastes', () => {
  it('writes one table cell per cell, escaped, line ends as line breaks', () => {
    expect(toHtmlTable([['a & b', '<i>'], ['two\nlines', '']])).toBe(
      '<meta charset="utf-8"><table><tr><td>a &amp; b</td><td>&lt;i&gt;</td></tr><tr><td>two<br>lines</td><td></td></tr></table>',
    );
  });

  it('marks the text columns so that a code keeps its leading zeros', () => {
    expect(toHtmlTable([['007', '7']], { textColumns: [true, false] })).toBe(
      '<meta charset="utf-8"><table><tr><td style="mso-number-format:\'\\@\'">007</td><td>7</td></tr></table>',
    );
  });

  it('escapes and decodes the character references', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
    expect(decodeEntities('&lt;b&gt; &amp; &quot;q&quot; &#233; &#xE9; &nbsp;&unknown;')).toBe('<b> & "q" é é \u00a0&unknown;');
    expect(decodeEntities('&Eacute;t&eacute; &agrave; No&euml;l, gar&ccedil;on, c&oelig;ur, 5 &euro;')).toBe('Été à Noël, garçon, cœur, 5 €');
  });
});

describe('the table a spreadsheet copies', () => {
  // The shape of what Excel puts on the clipboard: a document around the table, styles, comments.
  const excel = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><style><!--td {padding:0}--></style></head><body>
    <table border=0 cellpadding=0><col width=64 span=2>
    <!--StartFragment-->
     <tr height=20><td height=20 class=xl65 align=right>12,5</td><td class=xl66>Caf&eacute; &amp; th&#233;</td></tr>
     <tr height=20><td x:num="46037">15/01/2026</td><td>line 1<br>
       line 2</td></tr>
    <!--EndFragment-->
    </table></body></html>`;

  it('reads the cells of the first table: tags dropped, references decoded, line breaks kept', () => {
    expect(parseHtmlTable(excel)).toEqual([['12,5', 'Café & thé'], ['15/01/2026', 'line 1\nline 2']]);
  });

  it('round-trips what it writes', () => {
    const block = [['a & b', '007', ''], ['x\ny', '<z>', '"q"']];
    expect(parseHtmlTable(toHtmlTable(block, { textColumns: [false, true, false] }))).toEqual(block);
  });

  it('keeps every value in its column across merged cells', () => {
    const merged = '<table><tr><td rowspan="2">A</td><td colspan=2>B</td></tr><tr><td>c</td><td>d</td></tr><tr><th>e</th></tr></table>';
    expect(parseHtmlTable(merged)).toEqual([['A', 'B', ''], ['', 'c', 'd'], ['e']]);
  });

  it('answers null when there is no table', () => {
    expect(parseHtmlTable('<p>hello</p>')).toBeNull();
    expect(parseHtmlTable('')).toBeNull();
  });
});

describe('what a paste brings', () => {
  it('trusts the text when it has the cells', () => {
    expect(readClipboard({ plain: '1\t2\r\n3\t4\r\n', html: '<table><tr><td>x</td></tr></table>' })).toEqual([['1', '2'], ['3', '4']]);
    expect(readClipboard({ plain: 'alone', html: '<b>alone</b>' })).toEqual([['alone']]);
  });

  it('reads the table when there is no text, or when the text lost the cells', () => {
    const html = '<table><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></table>';
    expect(readClipboard({ plain: '', html })).toEqual([['1', '2'], ['3', '4']]);
    expect(readClipboard({ plain: '1 2 3 4', html })).toEqual([['1', '2'], ['3', '4']]);
    // One cell copied from a table: the text is right, there is nothing to recover.
    expect(readClipboard({ plain: 'x y', html: '<table><tr><td>x y</td></tr></table>' })).toEqual([['x y']]);
  });

  it('R-SMX-62 a paste brings values only: the styles, the classes and the number formats of the copied cells are left behind', () => {
    const styled = '<table><tr><td class=xl70 style="background:#FF0000;font-weight:700" bgcolor=red><b><font color="#00FF00">Completed</font></b></td><td x:num="46037" style="mso-number-format:\'dd/mm/yyyy\'">15/01/2026</td></tr></table>';
    expect(readClipboard({ html: styled, plain: '' })).toEqual([['Completed', '15/01/2026']]);
    expect(readClipboard({ html: styled, plain: '' }).flat().every((value) => typeof value === 'string' && !/[<>]|style|color/i.test(value))).toBe(true);
  });
});
