// The charts of the variance report, drawn in SVG without a library: the
// S-curve of the earned value (planned value, earned value, actual cost month
// by month) and the variance at completion of each value of a dimension. A
// web addition: the original had no chart. Each chart has a legend, direct
// labels, a readout under the pointer or the arrow keys, and its figures as a
// table; the text keeps the inks of the interface, colour only marks a series.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { BarDatum, CurvePoint } from '../../../domain/variance/charts';
import type { MonthKey } from '../../../domain/util/dates';
import type { Cents } from '../../../domain/util/money';
import { DataGrid, type GridColumn } from '../../kit/grid';

export interface ChartWords {
  t(key: string, params?: Record<string, unknown>): string;
  money(cents: Cents): string;
  month(month: MonthKey): string;
}

const SERIES = ['pv', 'ev', 'ac'] as const;
type Series = (typeof SERIES)[number];

/** An amount on an axis: short, in units. */
function short(cents: number): string {
  const units = cents / 100;
  const size = Math.abs(units);
  const cut = (value: number): string => String(Math.round(value * 10) / 10);
  if (size >= 1e9) return `${cut(units / 1e9)}G`;
  if (size >= 1e6) return `${cut(units / 1e6)}M`;
  if (size >= 1e3) return `${cut(units / 1e3)}k`;
  return String(Math.round(units));
}

/** A round step that cuts a span in about four. */
function stepOf(span: number): number {
  // Never under one unit of the currency: an empty chart keeps a readable axis.
  const raw = Math.max(span / 4, 100);
  const power = 10 ** Math.floor(Math.log10(raw));
  const lead = raw / power;
  return (lead <= 1 ? 1 : lead <= 2 ? 2 : lead <= 5 ? 5 : 10) * power;
}

/** A figure of a chart: the amount it stands for (what a sort and a filter compare) and how it reads. */
interface Figure { cents: Cents | null; text: string }
type FigureRow = { name: string; figures: Figure[] };

/** The figures of a chart as a table like another (principle B): sorted, filtered, copied, exported. */
function FiguresTable({ words, head, rows }: { words: ChartWords; head: string[]; rows: FigureRow[] }): JSX.Element {
  const columns: GridColumn<FigureRow>[] = head.map((title, at): GridColumn<FigureRow> => (at === 0
    ? { id: 'name', title, kind: 'text', width: 160, value: (row) => row.name }
    : { id: `f${at}`, title, kind: 'money', width: 130, value: (row) => row.figures[at - 1]?.cents ?? null, text: (row) => row.figures[at - 1]?.text ?? '' }));
  return (
    <details class="variance-chart__figures">
      <summary>{words.t('variance.chart.table')}</summary>
      <DataGrid<FigureRow>
        label={words.t('variance.chart.table')} columns={columns} rows={rows} rowId={(row) => row.name} selectable={false}
        embedded={{ maxRows: 8 }} stateKey={`variance.chart.${head.length}`} features={{ group: false }}
      />
    </details>
  );
}

export function SCurve({ points, statusMonth, words, compact }: { points: readonly CurvePoint[]; statusMonth: MonthKey; words: ChartWords; compact?: boolean }): JSX.Element {
  const [at, setAt] = useState<number | null>(null);
  const drawn = SERIES.filter((series) => points.some((point) => point[series] !== null));
  if (points.length === 0 || drawn.length === 0) return <p class="variance-chart__empty" data-testid="variance-curve-empty">{words.t('variance.chart.empty')}</p>;
  const width = 640;
  const height = compact ? 170 : 240;
  const box = { left: 52, right: width - 70, top: 14, bottom: height - 26 };
  const values = points.flatMap((point) => drawn.map((series) => point[series]).filter((value): value is number => value !== null));
  const step = stepOf(Math.max(...values, 0) - Math.min(...values, 0));
  const low = Math.floor(Math.min(...values, 0) / step) * step;
  const high = Math.max(Math.ceil(Math.max(...values, 0) / step) * step, low + step);
  const x = (index: number): number => (points.length === 1 ? (box.left + box.right) / 2 : box.left + ((box.right - box.left) * index) / (points.length - 1));
  const y = (value: number): number => box.bottom - ((box.bottom - box.top) * (value - low)) / (high - low);
  const ticks: number[] = [];
  for (let value = low; value <= high + step / 2; value += step) ticks.push(value);
  const every = Math.max(1, Math.ceil(points.length / (compact ? 5 : 8)));
  const statusIndex = points.findIndex((point) => point.month === statusMonth);
  const name = (series: Series): string => words.t(`variance.chart.${series}`);
  // The end of each line and its direct label; labels too close are moved apart.
  const ends = drawn.map((series) => {
    let last = -1;
    points.forEach((point, index) => { if (point[series] !== null) last = index; });
    return { series, index: last, value: points[last]![series]!, labelY: y(points[last]![series]!) };
  }).sort((a, b) => a.labelY - b.labelY);
  for (let index = 1; index < ends.length; index += 1) if (ends[index]!.labelY - ends[index - 1]!.labelY < 12) ends[index]!.labelY = ends[index - 1]!.labelY + 12;
  const move = (event: MouseEvent): void => {
    const rect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    let best = 0;
    points.forEach((_, index) => { if (Math.abs(x(index) - px) < Math.abs(x(best) - px)) best = index; });
    setAt(best);
  };
  const key = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const from = at ?? (statusIndex >= 0 ? statusIndex : 0);
    setAt(Math.min(points.length - 1, Math.max(0, from + (event.key === 'ArrowRight' ? 1 : -1))));
  };
  const shown = at === null ? null : points[at]!;
  return (
    <figure class="variance-chart" data-testid="variance-curve">
      <ul class="variance-chart__legend">
        {drawn.map((series) => <li key={series}><span class={`variance-chart__key variance-chart__key--${series}`} aria-hidden="true" />{name(series)}</li>)}
      </ul>
      <div class="variance-chart__plot">
        <svg
          viewBox={`0 0 ${width} ${height}`} role="img" aria-label={words.t('variance.chart.sCurve')} tabIndex={0}
          onMouseMove={move} onMouseLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}
        >
          {ticks.map((value) => (
            <g key={value}>
              <line class={value === 0 ? 'variance-chart__axis' : 'variance-chart__grid'} x1={box.left} x2={box.right} y1={y(value)} y2={y(value)} />
              <text class="variance-chart__tick" x={box.left - 6} y={y(value) + 3.5} text-anchor="end">{short(value)}</text>
            </g>
          ))}
          {points.map((point, index) => (index === points.length - 1 || (index % every === 0 && points.length - 1 - index >= every) ? (
            <text key={point.month} class="variance-chart__tick" x={x(index)} y={height - 8} text-anchor="middle">{words.month(point.month)}</text>
          ) : null))}
          {statusIndex >= 0 ? (
            <g>
              <line class="variance-chart__status" x1={x(statusIndex)} x2={x(statusIndex)} y1={box.top} y2={box.bottom} />
              <text class="variance-chart__tick" x={x(statusIndex) + (statusIndex > points.length / 2 ? -4 : 4)} y={box.top + 8} text-anchor={statusIndex > points.length / 2 ? 'end' : 'start'}>
                {words.t('variance.chart.statusMonth')}
              </text>
            </g>
          ) : null}
          {drawn.map((series) => (
            <polyline
              key={series} class={`variance-chart__line variance-chart__line--${series}`}
              points={points.map((point, index) => (point[series] === null ? '' : `${x(index)},${y(point[series]!)}`)).filter((pair) => pair !== '').join(' ')}
            />
          ))}
          {ends.map((end) => (
            <g key={end.series}>
              <circle class={`variance-chart__dot variance-chart__dot--${end.series}`} cx={x(end.index)} cy={y(end.value)} r="4" />
              <text class="variance-chart__label" x={x(end.index) + 8} y={end.labelY + 3.5}>{end.series.toUpperCase()} {short(end.value)}</text>
            </g>
          ))}
          {at !== null ? (
            <g>
              <line class="variance-chart__cross" x1={x(at)} x2={x(at)} y1={box.top} y2={box.bottom} />
              {drawn.map((series) => (shown![series] === null ? null : <circle key={series} class={`variance-chart__dot variance-chart__dot--${series}`} cx={x(at)} cy={y(shown![series]!)} r="4" />))}
            </g>
          ) : null}
        </svg>
        {shown && at !== null ? (
          <div class="variance-chart__tip" role="status" style={{ left: `${(x(at) / width) * 100}%` }} data-side={x(at) > width * 0.6 ? 'left' : 'right'} data-testid="variance-curve-tip">
            <strong>{words.month(shown.month)}</strong>
            {drawn.map((series) => (shown[series] === null ? null : (
              <span key={series}><span class={`variance-chart__key variance-chart__key--${series}`} aria-hidden="true" /><b>{words.money(shown[series]!)}</b> {name(series)}</span>
            )))}
          </div>
        ) : null}
      </div>
      <FiguresTable
        words={words} head={[words.t('variance.chart.month'), ...drawn.map(name)]}
        rows={points.map((point) => ({ name: words.month(point.month), figures: drawn.map((series) => ({ cents: point[series], text: point[series] === null ? '' : words.money(point[series]!) })) }))}
      />
    </figure>
  );
}

/** A bar from the zero line to its value, rounded at its far end only. */
function barPath(zero: number, to: number, top: number, thick: number): string {
  const radius = Math.min(4, Math.abs(to - zero));
  const turn = to >= zero ? radius : -radius;
  return `M${zero},${top} H${to - turn} Q${to},${top} ${to},${top + radius} V${top + thick - radius} Q${to},${top + thick} ${to - turn},${top + thick} H${zero} Z`;
}

export function VarianceBars({ bars, dimension, words, compact }: { bars: readonly BarDatum[]; dimension: string; words: ChartWords; compact?: boolean }): JSX.Element {
  const [at, setAt] = useState<number | null>(null);
  if (bars.length === 0) return <p class="variance-chart__empty" data-testid="variance-bars-empty">{words.t('variance.chart.empty')}</p>;
  const width = 640;
  const row = compact ? 22 : 26;
  const thick = 14;
  const top = 8;
  const height = top + bars.length * row + 6;
  const labelWidth = 170;
  const valueWidth = 96;
  const left = labelWidth + valueWidth;
  const right = width - valueWidth;
  const most = Math.max(...bars.map((bar) => Math.abs(bar.variance)), 1);
  const hasNegative = bars.some((bar) => bar.variance < 0);
  const hasPositive = bars.some((bar) => bar.variance > 0);
  const zero = hasNegative && hasPositive ? (left + right) / 2 : hasNegative ? right : left;
  const reach = hasNegative && hasPositive ? (right - left) / 2 : right - left;
  const signed = (cents: Cents): string => (cents > 0 ? `+${words.money(cents)}` : words.money(cents));
  const cut = (label: string): string => (label.length > 26 ? `${label.slice(0, 25)}…` : label);
  const title = words.t('variance.chart.bars', { dimension });
  const shown = at === null ? null : bars[at]!;
  return (
    <figure class="variance-chart" data-testid="variance-bars">
      <ul class="variance-chart__legend">
        {hasPositive ? <li><span class="variance-chart__swatch variance-chart__swatch--under" aria-hidden="true" />{words.t('variance.chart.under')}</li> : null}
        {hasNegative ? <li><span class="variance-chart__swatch variance-chart__swatch--over" aria-hidden="true" />{words.t('variance.chart.overrun')}</li> : null}
      </ul>
      <div class="variance-chart__plot">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} onMouseLeave={() => setAt(null)}>
          {bars.map((bar, index) => {
            const y = top + index * row;
            const to = zero + (bar.variance / most) * reach;
            return (
              <g key={bar.key} tabIndex={0} class="variance-chart__bar" onMouseEnter={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)} aria-label={`${bar.label}: ${signed(bar.variance)}`}>
                <rect x="0" y={y - (row - thick) / 2} width={width} height={row} fill="transparent" />
                <text class="variance-chart__name" x={labelWidth - 8} y={y + thick - 3} text-anchor="end">{cut(bar.label)}</text>
                {bar.variance !== 0 ? <path class={bar.variance < 0 ? 'variance-chart__fill--over' : 'variance-chart__fill--under'} d={barPath(zero, to, y, thick)} /> : null}
                <text class="variance-chart__label" x={bar.variance < 0 ? to - 6 : to + 6} y={y + thick - 3} text-anchor={bar.variance < 0 ? 'end' : 'start'}>{signed(bar.variance)}</text>
              </g>
            );
          })}
          <line class="variance-chart__axis" x1={zero} x2={zero} y1={top - 4} y2={height - 4} />
        </svg>
        {shown && at !== null ? (
          <div class="variance-chart__tip variance-chart__tip--row" role="status" style={{ top: `${((top + at * row) / height) * 100}%` }} data-testid="variance-bars-tip">
            <strong>{shown.label}</strong>
            <span><b>{signed(shown.variance)}</b> {words.t('variance.col.lines.vac')}</span>
            <span><b>{words.money(shown.baseline)}</b> {words.t('variance.col.lines.bac')}</span>
            <span><b>{words.money(shown.forecast)}</b> {words.t('variance.col.lines.eac')}</span>
            <span><b>{words.money(shown.actual)}</b> {words.t('variance.col.lines.ac')}</span>
          </div>
        ) : null}
      </div>
      <FiguresTable
        words={words} head={[dimension, words.t('variance.col.lines.bac'), words.t('variance.col.lines.eac'), words.t('variance.col.lines.ac'), words.t('variance.col.lines.vac')]}
        rows={bars.map((bar) => ({
          name: bar.label,
          figures: [
            { cents: bar.baseline, text: words.money(bar.baseline) }, { cents: bar.forecast, text: words.money(bar.forecast) },
            { cents: bar.actual, text: words.money(bar.actual) }, { cents: bar.variance, text: signed(bar.variance) },
          ],
        }))}
      />
    </figure>
  );
}
