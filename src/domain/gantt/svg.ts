// A Gantt chart as an SVG document, pure: the same shapes the screen draws,
// for the whole chart (every row, every day of its span), with the labels of
// the rows on the left, its title, its information line and its legend. The
// file is self-contained: it opens in a browser, prints and scales.
import type { Scale } from './axis';
import type { GanttColors } from './options';
import type { GanttRow } from './rows';
import { axisScene, bodyScene, type SceneInput, type Shape } from './scene';
import { textColorOn } from '../util/colors';

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (value: number): string => String(Math.round(value * 100) / 100);

/** One shape as an SVG element. */
export function shapeSvg(shape: Shape): string {
  switch (shape.kind) {
    case 'rect':
      return `<rect x="${n(shape.x)}" y="${n(shape.y)}" width="${n(Math.max(0, shape.w))}" height="${n(shape.h)}" fill="${shape.fill}"${shape.rx ? ` rx="${shape.rx}"` : ''}`
        + `${shape.stroke ? ` stroke="${shape.stroke}" stroke-width="${shape.strokeWidth ?? 1}"` : ''}${shape.opacity !== undefined ? ` opacity="${shape.opacity}"` : ''}/>`;
    case 'poly':
      return `<polygon points="${shape.points.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${shape.fill}"${shape.stroke ? ` stroke="${shape.stroke}" stroke-width="${shape.strokeWidth ?? 1}"` : ''}/>`;
    case 'line':
      return `<line x1="${n(shape.x1)}" y1="${n(shape.y1)}" x2="${n(shape.x2)}" y2="${n(shape.y2)}" stroke="${shape.stroke}" stroke-width="${shape.width}"${shape.dash ? ` stroke-dasharray="${shape.dash}"` : ''}/>`;
    case 'path':
      return `<path d="${shape.d}" fill="none" stroke="${shape.stroke}" stroke-width="${shape.width}"/>`;
    default:
      return `<text x="${n(shape.x)}" y="${n(shape.y)}" fill="${shape.fill}" font-size="${shape.size}"${shape.anchor ? ` text-anchor="${shape.anchor}"` : ''}${shape.bold ? ' font-weight="700"' : ''}>${escape(shape.text)}</text>`;
  }
}

export interface ExportInput extends Omit<SceneInput, 'left' | 'top' | 'width' | 'height' | 'hover' | 'movable' | 'rows'> {
  rows: readonly GanttRow[];
  scale: Scale;
  /** First and last day drawn. */
  first: number;
  last: number;
  title: string;
  info: string;
  legend: string;
  /** Name and colour of each stage drawn. */
  stageLegend: { name: string; color: string }[];
  notes: string[];
  /** The label of a row as the table shows it (critical mark included). */
  labelOf(row: GanttRow): string;
  labelWidth: number;
  colors: GanttColors;
  months?: readonly string[];
}

export interface ExportedSvg { svg: string; width: number; height: number }

/** The whole chart as one SVG document. */
export function exportSvg(input: ExportInput): ExportedSvg {
  const bandHeight = 20;
  const headerHeight = 44;
  const chartWidth = Math.max(120, Math.ceil((input.last - input.first + 1) * input.zoom));
  const bodyHeight = input.rows.length * input.rowHeight;
  const textLines = [input.info, input.legend, ...input.notes].filter((line) => line !== '');
  const topHeight = 34 + textLines.length * 16 + (input.stageLegend.length > 0 ? 22 : 0);
  const width = input.labelWidth + chartWidth;
  const height = topHeight + headerHeight + bodyHeight + 8;
  const window = { left: 0, top: 0, width: chartWidth, height: bodyHeight };
  const axis = axisScene({ scale: input.scale, origin: input.first, zoom: input.zoom, left: 0, width: chartWidth, bandHeight, headerHeight, colors: input.colors, months: input.months, today: input.today });
  const body = bodyScene({ ...input, origin: input.first, ...window });
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Arial, sans-serif">`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="8" y="22" font-size="16" font-weight="700" fill="${input.colors.header}">${escape(input.title)}</text>`,
  ];
  textLines.forEach((line, index) => out.push(`<text x="8" y="${42 + index * 16}" font-size="11" fill="#595959">${escape(line)}</text>`));
  let x = 8;
  for (const stage of input.stageLegend) {
    const w = Math.max(48, stage.name.length * 7 + 14);
    const y = 34 + textLines.length * 16;
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="16" rx="2" fill="${stage.color}"/>`);
    out.push(`<text x="${x + w / 2}" y="${y + 12}" font-size="11" text-anchor="middle" fill="${textColorOn(stage.color, input.colors.darkText)}">${escape(stage.name)}</text>`);
    x += w + 6;
  }
  // The labels of the rows.
  out.push(`<g transform="translate(0 ${topHeight})">`);
  out.push(`<rect x="0" y="0" width="${input.labelWidth}" height="${headerHeight}" fill="${input.colors.header}"/>`);
  input.rows.forEach((row, index) => {
    const y = headerHeight + index * input.rowHeight;
    if (row.level === 'root' || row.level === 'line') out.push(`<rect x="0" y="${y}" width="${input.labelWidth}" height="${input.rowHeight}" fill="${row.level === 'root' ? input.colors.rootRow : input.colors.lineRow}"/>`);
    out.push(`<text x="${8 + row.depth * 14}" y="${y + input.rowHeight / 2 + 4}" font-size="12"${row.level === 'root' ? ' font-weight="700"' : ''} fill="${input.colors.darkText}">${escape(input.labelOf(row))}</text>`);
  });
  out.push('</g>');
  out.push(`<g transform="translate(${input.labelWidth} ${topHeight})">${axis.header.map(shapeSvg).join('')}</g>`);
  out.push(`<g transform="translate(${input.labelWidth} ${topHeight + headerHeight})">`);
  for (const gridX of axis.grid) out.push(`<line x1="${n(gridX)}" y1="0" x2="${n(gridX)}" y2="${bodyHeight}" stroke="${input.colors.separator}" stroke-width="0.5"/>`);
  out.push(body.map(shapeSvg).join(''));
  out.push('</g></svg>');
  return { svg: out.join(''), width, height };
}
