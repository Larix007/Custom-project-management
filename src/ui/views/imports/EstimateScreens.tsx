// The middle screens of a structured import: the columns of the file mapped
// to the types of the catalogue, the columns with hours and no part, the rows
// mapped to the parts of the project, the project step of the costs without
// part (F-IMP-07..10). Each one shows what the session asks and hands the
// answers back; nothing is written here.
import type { JSX } from 'preact';
import { keyOfColumn, labelOfColumn } from '../../../domain/imports/estimate-content';
import { projectTypeChoices } from '../../../domain/imports/estimate-entries';
import { carriedText, IGNORE, isPartAnswer, mappedId, NO_ACTIVITY, PROJECT_LEVEL, rowDetail, uncheckedLine } from '../../../domain/imports/estimate-general';
import type { EstimateSession } from '../../../domain/imports/estimate-session';
import { Button } from '../../kit/Button';
import { useT } from '../../kit/context';
import { choiceColumn, DataGrid, type EditBatch, type GridColumn } from '../../kit/grid';

interface ScreenProps { session: EstimateSession; changed(): void; newType?(columnKey: string): void; /** F-IMP-07: opens the form of the type a column is mapped to. */ editType?(columnKey: string, typeId: string): void }

type Say = EstimateSession['setup']['say'];
/** "[saved]", "[proposed]": where an answer comes from, after the name of its row. */
const stated = (say: Say, name: string, state: string): string => (state === '' ? name : `${name} [${say(`EST_WIZ_STATE_${state.toUpperCase()}`)}]`);
/** One gesture of the grid (typed, pasted, filled) handed to the session answer by answer; nothing is written here. */
const answered = <R,>(batch: EditBatch<R>, keep: (rowId: string, value: string) => void, changed: () => void): void => {
  for (const edit of batch.edits) keep(edit.rowId, String(edit.value ?? ''));
  changed();
};
const GRID = { selectable: false, embedded: { maxRows: 12 }, features: { group: false } } as const;

/** F-IMP-07: each column of the file goes to a type, or is left out. */
export function ColumnsScreen({ session, changed, newType, editType }: ScreenProps): JSX.Element {
  const t = useT();
  const { say } = session.setup;
  const catalog = session.workspace.catalog();
  const types = [...catalog.names].map(([value, label]) => ({ value, label }));
  if (session.content.columns.length === 0) return <p>{say('EST_WIZ_EMPTY_COLUMNS')}</p>;
  type Row = { key: string; at: number; column: EstimateSession['content']['columns'][number] };
  const rows: Row[] = session.content.columns.map((column, at) => ({ key: keyOfColumn(column), at, column }));
  const columns: GridColumn<Row>[] = [
    { id: 'column', title: say('EST_WIZ_HEAD_COLUMNS'), kind: 'text', width: 320, value: (row) => stated(say, labelOfColumn(row.column), session.sources[row.key] ?? '') },
    choiceColumn<Row>({ id: 'type', title: say('EST_WIZ_HEAD_TYPES'), width: 280, none: say('EST_WIZ_DO_NOT_MAP'), choices: () => types, value: (row) => mappedId(row.column, session.mappings, catalog) }, t),
  ];
  return (
    <div class="stack">
      {types.length === 0 && <p class="imports__warning">{say('EST_WIZ_NO_TYPE')}</p>}
      <DataGrid<Row>
        {...GRID} testId="estimate-columns" label={say('EST_WIZ_HEAD_COLUMNS')} columns={columns} rows={rows} rowId={(row) => row.key} stateKey="imports.estimate.columns"
        rowAttributes={(row) => ({ 'data-testid': `estimate-map-${row.at}`, 'data-mapped': mappedId(row.column, session.mappings, catalog) })} onEdit={(batch) => answered(batch, (key, value) => session.setMapping(key, value), changed)}
        rowActionsShown="always" rowActionsWidth={editType ? 270 : 150}
        rowActions={newType || editType ? (row) => {
          const mapped = mappedId(row.column, session.mappings, catalog);
          return (
            <>
              {newType ? <Button size="sm" onClick={() => newType(row.key)}><span data-testid={`estimate-new-type-${row.at}`}>{say('EST_WIZ_NEW_TYPE')}</span></Button> : null}
              {editType ? <Button size="sm" disabled={mapped === '' ? say('EST_WIZ_NOT_MAPPED') : false} onClick={() => editType(row.key, mapped)}><span data-testid={`estimate-edit-type-${row.at}`}>{say('EST_WIZ_EDIT_TYPE')}</span></Button> : null}
            </>
          );
        } : undefined}
      />
    </div>
  );
}

/** F-IMP-08: the mapped columns with hours and no part checked: at the project level, or ignored. */
export function UncheckedScreen({ session, changed }: ScreenProps): JSX.Element {
  const t = useT();
  const { say } = session.setup;
  if (session.uncheckedAsked.length === 0) return <p>{say('EST_WIZ_EMPTY_UNCHECKED')}</p>;
  type Row = EstimateSession['uncheckedAsked'][number];
  const key = (row: Row): string => String(row.index);
  const choices = [{ value: PROJECT_LEVEL, label: say('EST_WIZ_PROJECT_LEVEL') }, { value: IGNORE, label: say('EST_WIZ_IGNORE') }];
  const columns: GridColumn<Row>[] = [
    { id: 'column', title: say('EST_WIZ_HEAD_COLS'), kind: 'text', width: 420, value: (row) => stated(say, uncheckedLine(session.content, row, say), session.uncheckedStates[key(row)] ?? '') },
    choiceColumn<Row>({ id: 'answer', title: t('imports.estimate.answer'), width: 220, choices: () => choices, value: (row) => session.unchecked[key(row)] ?? '' }, t),
  ];
  return (
    <DataGrid<Row>
      {...GRID} testId="estimate-unchecked" label={say('EST_WIZ_HEAD_COLS')} columns={columns} rows={session.uncheckedAsked} rowId={key} stateKey="imports.estimate.unchecked"
      rowAttributes={(row) => ({ 'data-testid': `estimate-answer-${key(row)}` })} onEdit={(batch) => answered(batch, (id, value) => session.setAnswer('unchecked', id, value), changed)}
    />
  );
}

/** F-IMP-09: a row of the file that is no part of the project goes to a free part, to the project level, or is ignored. */
export function PartsScreen({ session, changed }: ScreenProps): JSX.Element {
  const t = useT();
  const { say } = session.setup;
  const { asked, found, available } = session.partsAsked;
  const catalog = session.workspace.catalog();
  const taken = new Map<string, string>();
  for (const { row } of asked) {
    const answer = session.parts[String(row.row)] ?? '';
    if (isPartAnswer(answer)) taken.set(answer.trim().toLowerCase(), String(row.row));
  }
  const parts = [...available.values()];
  type Row = { key: string; row: (typeof asked)[number]['row']; found?: string };
  const rows: Row[] = [...asked.map(({ row }) => ({ key: String(row.row), row })), ...found.map(({ row, part }) => ({ key: `found-${row.row}`, row, found: part }))];
  const fixed = [{ value: PROJECT_LEVEL, label: say('EST_WIZ_PROJECT_LEVEL') }, { value: IGNORE, label: say('EST_WIZ_IGNORE') }];
  const columns: GridColumn<Row>[] = [
    {
      id: 'row', title: say('EST_WIZ_HEAD_ROWS'), kind: 'text', width: 300,
      value: (row) => (row.found !== undefined
        ? stated(say, say('EST_WIZ_ROW_CAPTION', { row: row.row.row, label: row.row.label }), 'same')
        : stated(say, say('EST_WIZ_ROW_CAPTION', { row: row.row.row, label: row.row.label.trim() || say('EST_NO_PART_NUMBER') }), session.partStates[row.key] ?? '')),
    },
    { id: 'carried', title: t('imports.estimate.carried'), kind: 'text', width: 260, value: (row) => (row.found !== undefined ? say('EST_WIZ_LOCKED') : carriedText(session.content, row.row, session.mappings, catalog, say)) },
    choiceColumn<Row>({
      id: 'answer', title: say('EST_WIZ_HEAD_FREE', { project: session.project }), width: 240,
      // A part found in the project is not asked: its line is locked on that part.
      editable: (row) => (row.found !== undefined ? say('EST_WIZ_LOCKED') : true),
      value: (row) => row.found ?? session.parts[row.key] ?? '',
      // A free part answers one row only: taken by another, it is no longer offered.
      choices: (row) => (row.found !== undefined ? [{ value: row.found, label: row.found }]
        : [...parts.filter((part) => (taken.get(part.toLowerCase()) ?? row.key) === row.key).map((part) => ({ value: part, label: part })), ...fixed]),
    }, t),
  ];
  return (
    <div class="stack">
      {asked.length === 0 && <p>{say(parts.length === 0 && found.length === 0 ? 'EST_WIZ_EMPTY_PARTS_NO_TARGET' : 'EST_WIZ_EMPTY_PARTS', { project: session.project })}</p>}
      {asked.length > 0 && parts.length === 0 && <p class="imports__muted">{say('EST_WIZ_NO_FREE_PART', { project: session.project })}</p>}
      <DataGrid<Row>
        {...GRID} testId="estimate-parts" label={say('EST_WIZ_HEAD_ROWS')} columns={columns} rows={rows} rowId={(row) => row.key} stateKey="imports.estimate.parts"
        rowAttributes={(row) => (row.found !== undefined ? {} : { 'data-testid': `estimate-answer-${row.key}`, title: rowDetail(session.content, row.row, session.mappings, catalog, say) })}
        onEdit={(batch) => answered(batch, (key, value) => session.setAnswer('parts', key, value), changed)}
      />
    </div>
  );
}

/** F-IMP-10: the project step that receives the costs without part of a column mapped to a step of the parts. */
export function StepsScreen({ session, changed, newType }: ScreenProps): JSX.Element {
  const t = useT();
  const { say } = session.setup;
  const names = session.projectNames;
  if (session.stepsAsked.length === 0) return <p>{say('EST_WIZ_EMPTY_STEPS')}</p>;
  type Row = EstimateSession['stepsAsked'][number] & { at: number };
  const rows: Row[] = session.stepsAsked.map((question, at) => ({ ...question, at }));
  const columns: GridColumn<Row>[] = [
    { id: 'column', title: say('EST_WIZ_HEAD_COLS'), kind: 'text', width: 280, value: (row) => stated(say, row.label, session.stepStates[row.key] ?? '') },
    { id: 'type', title: say('EST_WIZ_HEAD_TYPES'), kind: 'text', width: 200, value: (row) => row.typeName },
    choiceColumn<Row>({
      id: 'step', title: say('EST_WIZ_HEAD_STEPS'), width: 240, value: (row) => session.steps[row.key] ?? '',
      choices: (row) => projectTypeChoices(names, row.typeName, NO_ACTIVITY).map((choice) => ({ value: choice, label: choice === NO_ACTIVITY ? say('EST_WIZ_NO_ACTIVITY') : choice })),
    }, t),
  ];
  return (
    <div class="stack">
      {names.length === 0 && <p class="imports__muted">{say('EST_WIZ_NO_STEP')}</p>}
      <DataGrid<Row>
        {...GRID} testId="estimate-steps" label={say('EST_WIZ_HEAD_STEPS')} columns={columns} rows={rows} rowId={(row) => row.key} stateKey="imports.estimate.steps"
        rowAttributes={(row) => ({ 'data-testid': `estimate-step-${row.at}` })} onEdit={(batch) => answered(batch, (key, value) => session.setAnswer('steps', key, value), changed)}
        rowActionsShown="always" rowActionsWidth={150}
        rowActions={newType ? (row) => <Button size="sm" onClick={() => newType(row.key)}>{say('EST_WIZ_NEW_TYPE')}</Button> : undefined}
      />
    </div>
  );
}
