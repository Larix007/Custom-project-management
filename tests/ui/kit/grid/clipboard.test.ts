import { describe, expect, it } from 'vitest';
import { copyBlock, parseClipboard, planPaste, toClipboard } from '../../../../src/ui/kit/grid/clipboard';
import { addCell, extendTo, selectCell, selectRows } from '../../../../src/ui/kit/grid/selection';

const bounds = { rows: 6, cols: 4 };
const at = (plan: ReturnType<typeof planPaste>) => plan.targets.map((target) => `${target.row}:${target.col}=${target.text}`);

describe('clipboard text', () => {
  it('reads a spreadsheet copy: tabs, line ends, the final line end dropped', () => {
    expect(parseClipboard('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
    expect(parseClipboard('single')).toEqual([['single']]);
    expect(parseClipboard('')).toEqual([]);
    expect(parseClipboard('a\t\n\tb')).toEqual([['a', ''], ['', 'b']]);
  });

  it('reads quoted cells that hold line ends, tabs and doubled quotes', () => {
    expect(parseClipboard('"line 1\nline 2"\tb\n"say ""hi"""\t"t\tt"')).toEqual([['line 1\nline 2', 'b'], ['say "hi"', 't\tt']]);
    // A quote inside a cell that does not start with one is a plain character.
    expect(parseClipboard('5" pipe\tx')).toEqual([['5" pipe', 'x']]);
  });

  it('writes a block that reads back cell for cell', () => {
    const block = [['a', 'multi\nline'], ['say "hi"', 'tab\there'], ['', 'plain']];
    expect(parseClipboard(toClipboard(block))).toEqual(block);
    expect(toClipboard([['a', 'b'], ['c', 'd']])).toBe('a\tb\nc\td');
  });

  it('copies the bounding rectangle of the selection', () => {
    const selection = extendTo(selectCell({ row: 1, col: 1 }), { row: 2, col: 2 });
    expect(copyBlock(selection, bounds, (row, col) => `${row}${col}`)).toEqual([['11', '12'], ['21', '22']]);
  });
});

describe('planPaste', () => {
  it('lays a block from the active cell, beyond the selection', () => {
    const plan = planPaste([['a', 'b'], ['c', 'd']], selectCell({ row: 1, col: 1 }), bounds);
    expect(at(plan)).toEqual(['1:1=a', '1:2=b', '2:1=c', '2:2=d']);
    expect(plan.clipped).toBe(0);
  });

  it('fills every selected cell with a single value, over several ranges', () => {
    let selection = extendTo(selectCell({ row: 0, col: 0 }), { row: 1, col: 1 });
    selection = addCell(selection, { row: 4, col: 3 });
    const plan = planPaste([['x']], selection, bounds);
    expect(at(plan)).toEqual(['0:0=x', '0:1=x', '1:0=x', '1:1=x', '4:3=x']);
  });

  it('repeats a block as a pattern over a range that is a multiple of it', () => {
    const selection = extendTo(selectCell({ row: 0, col: 0 }), { row: 3, col: 1 });
    const plan = planPaste([['a', 'b'], ['c', 'd']], selection, bounds);
    expect(at(plan)).toEqual(['0:0=a', '0:1=b', '1:0=c', '1:1=d', '2:0=a', '2:1=b', '3:0=c', '3:1=d']);
  });

  it('repeats one row of values down a column range', () => {
    const selection = extendTo(selectCell({ row: 2, col: 1 }), { row: 4, col: 2 });
    expect(at(planPaste([['p', 'q']], selection, bounds))).toEqual(['2:1=p', '2:2=q', '3:1=p', '3:2=q', '4:1=p', '4:2=q']);
  });

  it('pastes from the top-left corner when the range is not a multiple of the block', () => {
    const selection = extendTo(selectCell({ row: 0, col: 0 }), { row: 2, col: 0 });
    expect(at(planPaste([['a'], ['b']], selection, bounds))).toEqual(['0:0=a', '1:0=b']);
  });

  it('counts what falls outside the table instead of pasting it', () => {
    const plan = planPaste([['a', 'b', 'c'], ['d', 'e', 'f']], selectCell({ row: 5, col: 2 }), bounds);
    expect(at(plan)).toEqual(['5:2=a', '5:3=b']);
    expect(plan.clipped).toBe(4);
  });

  it('skips the missing cells of a ragged block and pastes nothing for an empty one', () => {
    expect(at(planPaste([['a', 'b'], ['c']], selectCell({ row: 0, col: 0 }), bounds))).toEqual(['0:0=a', '0:1=b', '1:0=c']);
    expect(planPaste([], selectCell({ row: 0, col: 0 }), bounds)).toEqual({ targets: [], clipped: 0 });
  });

  it('pastes a row of values on whole selected rows from their first cell', () => {
    const selection = selectRows(selectCell({ row: 0, col: 0 }), 3, bounds, 'replace');
    expect(at(planPaste([['a', 'b']], selection, bounds))).toEqual(['3:0=a', '3:1=b', '3:2=a', '3:3=b']);
  });
});
