// The exports of a Gantt chart: the whole chart as an SVG file (vector), as a
// PNG file (the same SVG drawn on a canvas) and on paper or as a PDF (the SVG
// placed in the page by the print stylesheet of the view). Everything is drawn
// on this computer: no network, no font or image fetched.
import type { GanttModel } from '../../../application/gantt/model';
import type { FileGateway } from '../../../application/ports/files';
import { scaleOfZoom, type Scale } from '../../../domain/gantt/axis';
import type { GanttRow } from '../../../domain/gantt/rows';
import { exportSvg, type ExportedSvg } from '../../../domain/gantt/svg';
import { fromSerial } from '../../../domain/util/dates';
import type { App } from '../../shell/app-model';
import { rowLabel } from './columns';

/** The widest and tallest canvas drawn; a larger chart is scaled down to fit. */
const MAX_SIDE = 16000;

export function saveSvg(files: FileGateway, name: string, chart: ExportedSvg): void {
  files.saveText(`${name}.svg`, chart.svg, 'image/svg+xml');
}

/** Draws the SVG on a canvas and hands the PNG; resolves false when the browser cannot draw it. */
export function savePng(files: FileGateway, name: string, chart: ExportedSvg): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chart.svg)}`;
    image.onload = () => {
      const scale = Math.min(2, MAX_SIDE / Math.max(chart.width, chart.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(chart.width * scale));
      canvas.height = Math.max(1, Math.round(chart.height * scale));
      const context = canvas.getContext('2d');
      if (!context) { resolve(false); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) { resolve(false); return; }
        void blob.arrayBuffer().then((buffer) => {
          files.saveBytes(`${name}.png`, new Uint8Array(buffer), 'image/png');
          resolve(true);
        });
      }, 'image/png');
    };
    image.onerror = () => resolve(false);
    image.src = url;
  });
}

export interface ChartExport {
  model: GanttModel;
  rows: readonly GanttRow[];
  scale: Scale;
  zoom: number;
  floats: boolean;
  links: boolean;
  months: readonly string[];
  first: number;
  last: number;
  name: string;
}

/** The widest drawing exported: beyond it the days are narrowed, never cut. */
const MAX_EXPORT_WIDTH = 12000;

/** The chart as shown (rows of the table, in their order; the whole time span) as one SVG document. */
export function chartSvg(app: App, input: ChartExport): ExportedSvg {
  const { model } = input;
  const days = input.last - input.first + 1;
  const zoom = Math.min(input.zoom, MAX_EXPORT_WIDTH / days);
  return exportSvg({
    rows: input.rows, markers: model.markers, links: input.links ? model.links : [], colors: model.options.colors,
    stageColor: (rank) => model.stages.find((stage) => stage.rank === rank)?.color ?? model.options.colors.noStage,
    origin: input.first, first: input.first, last: input.last, zoom, scale: scaleOfZoom(zoom), rowHeight: 24, today: model.today,
    floats: input.floats, floatText: (count) => app.t('gantt.float', { days: count }), months: input.months,
    title: `${input.name} - ${model.scopeLabel}`, info: model.info(input.scale), legend: model.legendText, stageLegend: model.legend,
    notes: model.baselineNote === '' ? [] : [model.baselineNote], labelOf: (row) => rowLabel(model, row), labelWidth: 300,
  });
}

/** Exports the chart: a vector file, an image, or the printer (which also saves as PDF) with the page laid out by the print stylesheet. */
export async function exportChart(app: App, input: ChartExport, format: 'svg' | 'png' | 'print'): Promise<void> {
  const chart = chartSvg(app, input);
  const name = input.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'gantt';
  if (format === 'svg') { saveSvg(app.env.files, name, chart); app.notifier.note(app.t('records.exported', { file: `${name}.svg` })); return; }
  if (format === 'png') {
    const done = await savePng(app.env.files, name, chart);
    app.notifier.note(done ? app.t('records.exported', { file: `${name}.png` }) : app.t('gantt.export.failed'), done ? undefined : { level: 'warning' });
    return;
  }
  // Print: the drawing alone on the page, as wide as the sheet; removed once printed.
  const sheet = document.createElement('div');
  sheet.className = 'gantt__print';
  sheet.setAttribute('data-testid', 'gantt-print');
  sheet.innerHTML = chart.svg.replace(/^<svg /, '<svg preserveAspectRatio="xMinYMin meet" ');
  document.querySelectorAll('.gantt__print').forEach((old) => old.remove());
  document.body.append(sheet);
  document.documentElement.classList.add('gantt-printing');
  const done = (): void => {
    document.documentElement.classList.remove('gantt-printing');
    sheet.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

/** What the pointer reads on a bar or on a milestone: the row in words. */
export function tooltipOf(app: App, model: GanttModel, row: GanttRow, hit: { part?: string; mark?: string }): string[] {
  const { t } = app;
  const date = (day: number): string => fromSerial(day) ?? '';
  if (hit.mark) {
    const mark = (model.markers.get(row.id) ?? []).find((candidate) => candidate.id === hit.mark);
    if (mark) return [mark.name, date(mark.day), `${t(`gantt.marker.${mark.state}`)}${mark.missing ? ` - ${t('gantt.marker.missing')}` : ''}`];
  }
  const lines = [row.line !== '' && row.level !== 'root' && row.level !== 'line' ? `${row.label} - ${row.line}` : row.label];
  if (row.kind === 'none' && row.state !== 'rollup') lines.push(t('gantt.tip.noDate'));
  else if (row.end > 0) lines.push(row.start === row.end ? date(row.end) : t('gantt.tip.dates', { start: date(row.start), end: date(row.end) }));
  if (row.state !== 'rollup') lines.push(row.status !== '' ? `${row.status} - ${t(`gantt.state.${row.state}`)}` : t(`gantt.state.${row.state}`));
  if (row.float !== null && row.float !== undefined) lines.push(t('gantt.tip.float', { days: row.float }));
  if (row.critical) lines.push(t('gantt.tip.critical'));
  if (row.baseline && row.end > 0) lines.push(t('gantt.tip.baseline', { date: date(row.baseline.end), shift: row.end - row.baseline.end > 0 ? `+${row.end - row.baseline.end}` : String(row.end - row.baseline.end) }));
  return lines;
}
