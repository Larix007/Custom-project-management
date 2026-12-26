// Columns the tables of settings share. A choice column: its cells hold one
// of a few choices (a list, a mapping), show the label of the value, are
// edited in the searchable list, and a text typed, pasted or filled is read
// as a value or as a label. A check column: a box ticked by a click or Space,
// and "yes", "no", "true", "0" pasted from a sheet. Anything else is refused
// with its reason, like every entry of the grid.
import { foldText } from '../../../domain/records/listing';
import { choiceLabel, type Choice } from '../choices';
import type { Translate } from '../context';
import type { GridColumn, GridEntry } from './types';

/** The value a text stands for among the choices: the value itself, else the choice of that label; empty text is "none". */
export function readChoice(choices: readonly Choice[], typed: string, t: Translate): GridEntry {
  const text = typed.trim();
  if (text === '') return { ok: true, value: '' };
  const exact = choices.find((choice) => choice.value === text);
  if (exact) return { ok: true, value: exact.value };
  const wanted = foldText(text);
  const named = choices.filter((choice) => foldText(choice.label) === wanted);
  if (named.length === 1) return { ok: true, value: named[0]!.value };
  return { ok: false, problem: t(named.length > 1 ? 'grid.choice.ambiguous' : 'grid.choice.unknown', { value: text }) };
}

export interface ChoiceColumnSpec<R> {
  id: string;
  title: string;
  width?: number;
  /** The value held ("" for none). */
  value(row: R): string;
  choices(row: R): readonly Choice[];
  editable?: GridColumn<R>['editable'];
  /** What an empty cell shows ("Do not map"); nothing by default. */
  none?: string;
}

export function choiceColumn<R>(spec: ChoiceColumnSpec<R>, t: Translate): GridColumn<R> {
  return {
    id: spec.id, title: spec.title, kind: 'list', width: spec.width, value: spec.value, choices: spec.choices, editable: spec.editable ?? true, series: false,
    text: (row) => (spec.value(row) === '' ? spec.none ?? '' : choiceLabel(spec.choices(row), spec.value(row))),
    // The editor starts from the label; "none" is an empty text.
    editText: (row) => choiceLabel(spec.choices(row), spec.value(row)),
    parse: (typed, row) => (spec.none !== undefined && typed.trim() === spec.none ? { ok: true, value: '' } : readChoice(spec.choices(row), typed, t)),
  };
}

const YES = ['true', '1', 'x', 'yes', 'y', 'oui', 'o'];
const NO = ['false', '0', '', 'no', 'n', 'non'];

/** The box a text stands for: the words of a sheet for yes and no, in the two languages and in that of the user. */
export function readCheck(typed: string, t: Translate): GridEntry {
  const text = foldText(typed.trim());
  if (YES.includes(text) || text === foldText(t('kit.yes'))) return { ok: true, value: true };
  if (NO.includes(text) || text === foldText(t('kit.no'))) return { ok: true, value: false };
  return { ok: false, problem: t('grid.check.unknown', { value: typed.trim() }) };
}

export interface CheckColumnSpec<R> {
  id: string;
  title: string;
  width?: number;
  value(row: R): boolean;
  editable?: GridColumn<R>['editable'];
}

export function checkColumn<R>(spec: CheckColumnSpec<R>, t: Translate): GridColumn<R> {
  return {
    id: spec.id, title: spec.title, kind: 'bool', width: spec.width ?? 96, value: spec.value, editable: spec.editable ?? true, series: false,
    text: (row) => t(spec.value(row) ? 'kit.yes' : 'kit.no'), editText: (row) => String(spec.value(row)), parse: (typed) => readCheck(typed, t),
  };
}
