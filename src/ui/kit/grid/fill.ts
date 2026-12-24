// The series a fill handle continues (architecture § 8 bis B), read from the
// texts of the cells dragged from: numbers with a constant step, dates and
// months, names of days and of months, a text that ends with a number; any
// other content repeats as a pattern. Pure: texts in, texts out.
import { addDays, addMonths, addMonthsToKey, diffDays, isIsoDate, isMonthKey, monthsBetween, partsOf, type IsoDate, type MonthKey } from '../../../domain/util/dates';

export interface SeriesOptions {
  /** The cells filled come BEFORE the source (dragging up or left): the series runs backwards. */
  reverse?: boolean;
  /** `false`: no series is looked for, the source repeats (lists, references, check boxes). */
  series?: boolean;
}

/** value(k) of the series for the k-th cell after the source (k ≥ 1), or before it (k ≤ -1). */
type Series = (k: number) => string;

// Long names first, then the short ones; English before French where a short name is both ("mar").
const CYCLES: readonly (readonly string[])[] = [
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
  ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'],
  ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'],
];

const mod = (value: number, size: number): number => ((value % size) + size) % size;

/** The step shared by every pair of neighbours, or null when they differ. */
function constantStep(values: readonly number[], same: (a: number, b: number) => boolean = (a, b) => a === b): number | null {
  if (values.length < 2) return null;
  const step = values[1]! - values[0]!;
  for (let index = 2; index < values.length; index++) if (!same(values[index]! - values[index - 1]!, step)) return null;
  return step;
}

interface Numeric {
  /** The value as an integer of 10^-decimals. */
  scaled: number;
  decimals: number;
  comma: boolean;
}

/** A plain number as typed: digits, an optional sign, a point or a comma before the decimals; spaces group thousands. */
function readNumeric(text: string): Numeric | null {
  const compact = text.replace(/[\s\u00a0\u202f]/g, '');
  const match = /^([+-]?)(\d+)(?:([.,])(\d+))?$/.exec(compact);
  if (!match) return null;
  const decimals = match[4]?.length ?? 0;
  if (match[2]!.length + decimals > 15) return null;
  const scaled = Number(`${match[2]}${match[4] ?? ''}`) * (match[1] === '-' ? -1 : 1);
  return { scaled, decimals, comma: match[3] === ',' };
}

function numberSeries(source: readonly string[]): Series | null {
  const read = source.map(readNumeric);
  if (read.some((value) => value === null) || read.length < 2) return null;
  const numbers = read as Numeric[];
  const decimals = Math.max(...numbers.map((value) => value.decimals));
  const comma = numbers.some((value) => value.comma);
  const scaled = numbers.map((value) => value.scaled * 10 ** (decimals - value.decimals));
  const step = constantStep(scaled);
  if (step === null) return null;
  const write = (value: number): string => {
    const digits = String(Math.abs(value)).padStart(decimals + 1, '0');
    const whole = digits.slice(0, digits.length - decimals);
    const text = decimals > 0 ? `${whole}${comma ? ',' : '.'}${digits.slice(-decimals)}` : whole;
    return value < 0 ? `-${text}` : text;
  };
  return (k) => write(k > 0 ? scaled[scaled.length - 1]! + k * step : scaled[0]! + k * step);
}

function dateSeries(source: readonly string[]): Series | null {
  if (!source.every(isIsoDate)) return null;
  const dates = source as readonly IsoDate[];
  const first = dates[0]!;
  const last = dates[dates.length - 1]!;
  if (dates.length === 1) return (k) => addDays(first, k);
  // Same day of the month, a constant number of months apart: a monthly series.
  const sameDay = dates.every((date) => partsOf(date).d === partsOf(first).d);
  const months = constantStep(dates.map((date) => monthsBetween(first, date)));
  if (sameDay && months !== null && months !== 0) return (k) => (k > 0 ? addMonths(last, k * months) : addMonths(first, k * months));
  const days = constantStep(dates.map((date) => diffDays(first, date)));
  if (days === null) return null;
  return (k) => (k > 0 ? addDays(last, k * days) : addDays(first, k * days));
}

function monthSeries(source: readonly string[]): Series | null {
  if (!source.every(isMonthKey)) return null;
  const keys = source as readonly MonthKey[];
  const index = (key: MonthKey): number => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7));
  const step = keys.length === 1 ? 1 : constantStep(keys.map(index));
  if (step === null) return null;
  return (k) => (k > 0 ? addMonthsToKey(keys[keys.length - 1]!, k * step) : addMonthsToKey(keys[0]!, k * step));
}

/** The writing of a name as the source writes it: UPPER, lower or Capitalised. */
function likeCase(name: string, model: string): string {
  if (model.length > 1 && model === model.toUpperCase()) return name.toUpperCase();
  if (model[0] === model[0]!.toUpperCase()) return name[0]!.toUpperCase() + name.slice(1);
  return name;
}

function cycleSeries(source: readonly string[]): Series | null {
  for (const cycle of CYCLES) {
    const dotted = source.every((text) => text.endsWith('.'));
    const positions = source.map((text) => cycle.indexOf((dotted ? text.slice(0, -1) : text).toLowerCase()));
    if (positions.some((position) => position < 0)) continue;
    const size = cycle.length;
    let step = 1;
    if (positions.length > 1) {
      const found = constantStep(positions, (a, b) => mod(a, size) === mod(b, size));
      // The names are of this cycle but follow no step: another cycle may read them ("mar", "mer").
      if (found === null || mod(found, size) === 0) continue;
      step = mod(found, size);
    }
    const first = positions[0]!;
    const last = positions[positions.length - 1]!;
    return (k) => likeCase(cycle[mod((k > 0 ? last : first) + k * step, size)]!, source[0]!) + (dotted ? '.' : '');
  }
  return null;
}

/** "Task 7", "Q1-2026 lot 03": the text around the LAST number is kept, the number counts on, zeros kept. */
function textNumberSeries(source: readonly string[]): Series | null {
  const parts = source.map((text) => /^(.*?)(\d+)(\D*)$/.exec(text));
  if (parts.some((part) => part === null)) return null;
  const read = parts as RegExpExecArray[];
  const [, prefix, , suffix] = read[0]!;
  if (prefix!.trim() === '' && suffix === '') return null;
  if (read.some((part) => part[1] !== prefix || part[3] !== suffix || part[2]!.length > 15)) return null;
  const numbers = read.map((part) => Number(part[2]));
  const step = numbers.length === 1 ? 1 : constantStep(numbers);
  if (step === null) return null;
  const width = read.every((part) => part[2]!.length === read[0]![2]!.length) && read.some((part) => part[2]![0] === '0') ? read[0]![2]!.length : 0;
  const first = numbers[0]!;
  const last = numbers[numbers.length - 1]!;
  return (k) => {
    const value = Math.max(0, (k > 0 ? last : first) + k * step);
    return `${prefix}${String(value).padStart(width, '0')}${suffix}`;
  };
}

export type SeriesKind = 'number' | 'date' | 'month' | 'cycle' | 'textNumber' | 'repeat';

function detect(source: readonly string[]): { kind: SeriesKind; at: Series } | null {
  const trimmed = source.map((text) => text.trim());
  if (trimmed.some((text) => text.length === 0)) return null;
  const candidates: [SeriesKind, (texts: readonly string[]) => Series | null][] = [
    ['date', dateSeries], ['month', monthSeries], ['number', numberSeries], ['cycle', cycleSeries], ['textNumber', textNumberSeries],
  ];
  for (const [kind, build] of candidates) {
    const at = build(trimmed);
    if (at) return { kind, at };
  }
  return null;
}

/** What the fill handle will do with these cells: the kind of series found, `repeat` when there is none. */
export function seriesKind(source: readonly string[]): SeriesKind {
  return detect(source)?.kind ?? 'repeat';
}

/**
 * The `count` texts that continue the source: its series when it has one,
 * else the source again and again. With `reverse` the texts are those of the
 * cells BEFORE the source, the nearest first.
 */
export function extendSeries(source: readonly string[], count: number, options: SeriesOptions = {}): string[] {
  if (source.length === 0 || count <= 0) return [];
  const found = options.series === false ? null : detect(source);
  const result: string[] = [];
  for (let index = 1; index <= count; index++) {
    if (found) result.push(found.at(options.reverse ? -index : index));
    else result.push(options.reverse ? source[mod(-index, source.length)]! : source[(index - 1) % source.length]!);
  }
  return result;
}
