// Copy and paste of blocks of cells, compatible with spreadsheets (TSV):
// reading the clipboard text, writing a block, and where a pasted block goes
// (architecture § 8 bis B; R-APP-18, F-APP-34: one value pasted many times;
// R-SMX-62: a paste brings values only). The HTML side is in clipboard-html.
import type { Bounds, Range, Selection } from './selection';

/**
 * The rows and cells of a clipboard text: cells separated by tabs, rows by
 * line ends; a cell between double quotes may hold tabs, line ends and
 * doubled quotes. The final line end of a spreadsheet copy is dropped.
 */
export function parseClipboard(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atCellStart = true;
  const source = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && atCellStart) {
      quoted = true;
      atCellStart = false;
    } else if (char === '\t') {
      row.push(cell);
      cell = '';
      atCellStart = true;
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      atCellStart = true;
    } else {
      cell += char;
      atCellStart = false;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** A block of texts as a clipboard text a spreadsheet reads back cell for cell. */
export function toClipboard(block: readonly (readonly string[])[]): string {
  return block
    .map((row) => row.map((cell) => (/["\t\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join('\t'))
    .join('\n');
}

export interface PasteTarget {
  row: number;
  col: number;
  text: string;
}

export interface PastePlan {
  targets: PasteTarget[];
  /** Values of the block that fell outside the table. */
  clipped: number;
}

function blockSize(block: readonly (readonly string[])[]): { height: number; width: number } {
  return { height: block.length, width: block.reduce((widest, row) => Math.max(widest, row.length), 0) };
}

function tile(block: readonly (readonly string[])[], range: Range, bounds: Bounds, into: Map<string, PasteTarget>): void {
  const { height, width } = blockSize(block);
  for (let row = range.top; row <= Math.min(range.bottom, bounds.rows - 1); row++) {
    for (let col = range.left; col <= Math.min(range.right, bounds.cols - 1); col++) {
      const text = block[(row - range.top) % height]?.[(col - range.left) % width] ?? '';
      into.set(`${row}:${col}`, { row, col, text });
    }
  }
}

/**
 * Where each value of a pasted block goes:
 * - one value fills every selected cell;
 * - a block repeats as a pattern over a range whose height and width are
 *   multiples of its own;
 * - otherwise the block is laid from the top-left cell of the range, beyond
 *   the range if needed; what falls outside the table is counted, not pasted.
 */
export function planPaste(block: readonly (readonly string[])[], selection: Selection, bounds: Bounds): PastePlan {
  const { height, width } = blockSize(block);
  const targets = new Map<string, PasteTarget>();
  let clipped = 0;
  if (height === 0 || width === 0) return { targets: [], clipped: 0 };
  for (const range of selection.ranges) {
    const rangeHeight = range.bottom - range.top + 1;
    const rangeWidth = range.right - range.left + 1;
    const single = rangeHeight === 1 && rangeWidth === 1;
    if (!single && rangeHeight % height === 0 && rangeWidth % width === 0) {
      tile(block, range, bounds, targets);
      continue;
    }
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const row = range.top + r;
        const col = range.left + c;
        if (c >= (block[r]?.length ?? 0)) continue;
        if (row >= bounds.rows || col >= bounds.cols) {
          clipped += 1;
          continue;
        }
        targets.set(`${row}:${col}`, { row, col, text: block[r]![c]! });
      }
    }
  }
  return { targets: Array.from(targets.values()).sort((a, b) => a.row - b.row || a.col - b.col), clipped };
}

/**
 * The selected cells as a block of texts for the clipboard: the rows and the
 * columns the ranges touch. Ranges side by side or one above the other join
 * as a spreadsheet joins them; a cell of the block that no range covers is
 * left empty.
 */
export function copyBlock(selection: Selection, bounds: Bounds, textAt: (row: number, col: number) => string): string[][] {
  if (selection.ranges.length === 0 || bounds.rows === 0 || bounds.cols === 0) return [];
  const rows = new Set<number>();
  const cols = new Set<number>();
  for (const range of selection.ranges) {
    for (let row = range.top; row <= Math.min(range.bottom, bounds.rows - 1); row++) rows.add(row);
    for (let col = range.left; col <= Math.min(range.right, bounds.cols - 1); col++) cols.add(col);
  }
  const single = selection.ranges.length === 1;
  const covered = (row: number, col: number): boolean =>
    single || selection.ranges.some((range) => row >= range.top && row <= range.bottom && col >= range.left && col <= range.right);
  const orderedCols = Array.from(cols).sort((a, b) => a - b);
  return Array.from(rows).sort((a, b) => a - b).map((row) => orderedCols.map((col) => (covered(row, col) ? textAt(row, col) : '')));
}
