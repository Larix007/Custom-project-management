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

interface ScreenProps { session: EstimateSession; changed(): void; newType?(columnKey: string): void }

const State = ({ session, state }: { session: EstimateSession; state: string }): JSX.Element | null =>
  (state === '' ? null : <span class="imports__muted"> [{session.setup.say(`EST_WIZ_STATE_${state.toUpperCase()}`)}]</span>);

/** F-IMP-07: each column of the file goes to a type, or is left out. */
export function ColumnsScreen({ session, changed, newType }: ScreenProps): JSX.Element {
  const { say } = session.setup;
  const catalog = session.workspace.catalog();
  const types = [...catalog.names];
  if (session.content.columns.length === 0) return <p>{say('EST_WIZ_EMPTY_COLUMNS')}</p>;
  return (
    <div class="imports__scroll">
      {types.length === 0 && <p class="imports__warning">{say('EST_WIZ_NO_TYPE')}</p>}
      <table class="table" data-testid="estimate-columns">
        <thead><tr><th>{say('EST_WIZ_HEAD_COLUMNS')}</th><th>{say('EST_WIZ_HEAD_TYPES')}</th><th /></tr></thead>
        <tbody>
          {session.content.columns.map((column, at) => {
            const key = keyOfColumn(column);
            return (
              <tr key={column.index}>
                <td>{labelOfColumn(column)}<State session={session} state={session.sources[key] ?? ''} /></td>
                <td>
                  <select class="input" value={mappedId(column, session.mappings, catalog)} data-testid={`estimate-map-${at}`}
                    onChange={(event) => { session.setMapping(key, (event.target as HTMLSelectElement).value); changed(); }}>
                    <option value="">{say('EST_WIZ_DO_NOT_MAP')}</option>
                    {types.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </td>
                <td>{newType && <Button size="sm" onClick={() => newType(key)}><span data-testid={`estimate-new-type-${at}`}>{say('EST_WIZ_NEW_TYPE')}</span></Button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** F-IMP-08: the mapped columns with hours and no part checked: at the project level, or ignored. */
export function UncheckedScreen({ session, changed }: ScreenProps): JSX.Element {
  const { say } = session.setup;
  if (session.uncheckedAsked.length === 0) return <p>{say('EST_WIZ_EMPTY_UNCHECKED')}</p>;
  return (
    <div class="imports__scroll">
      <table class="table" data-testid="estimate-unchecked">
        <thead><tr><th>{say('EST_WIZ_HEAD_COLS')}</th><th /></tr></thead>
        <tbody>
          {session.uncheckedAsked.map((column) => {
            const key = String(column.index);
            return (
              <tr key={key}>
                <td>{uncheckedLine(session.content, column, say)}<State session={session} state={session.uncheckedStates[key] ?? ''} /></td>
                <td>
                  <select class="input" value={session.unchecked[key] ?? ''} data-testid={`estimate-answer-${key}`}
                    onChange={(event) => { session.setAnswer('unchecked', key, (event.target as HTMLSelectElement).value); changed(); }}>
                    <option value="" />
                    <option value={PROJECT_LEVEL}>{say('EST_WIZ_PROJECT_LEVEL')}</option>
                    <option value={IGNORE}>{say('EST_WIZ_IGNORE')}</option>
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** F-IMP-09: a row of the file that is no part of the project goes to a free part, to the project level, or is ignored. */
export function PartsScreen({ session, changed }: ScreenProps): JSX.Element {
  const { say } = session.setup;
  const { asked, found, available } = session.partsAsked;
  const catalog = session.workspace.catalog();
  const taken = new Map<string, string>();
  for (const { row } of asked) {
    const answer = session.parts[String(row.row)] ?? '';
    if (isPartAnswer(answer)) taken.set(answer.trim().toLowerCase(), String(row.row));
  }
  const parts = [...available.values()];
  return (
    <div class="imports__scroll">
      {asked.length === 0 && <p>{say(parts.length === 0 && found.length === 0 ? 'EST_WIZ_EMPTY_PARTS_NO_TARGET' : 'EST_WIZ_EMPTY_PARTS', { project: session.project })}</p>}
      {asked.length > 0 && parts.length === 0 && <p class="imports__muted">{say('EST_WIZ_NO_FREE_PART', { project: session.project })}</p>}
      <table class="table" data-testid="estimate-parts">
        <thead><tr><th>{say('EST_WIZ_HEAD_ROWS')}</th><th /><th>{say('EST_WIZ_HEAD_FREE', { project: session.project })}</th></tr></thead>
        <tbody>
          {asked.map(({ row }) => {
            const key = String(row.row);
            const answer = session.parts[key] ?? '';
            return (
              <tr key={key} title={rowDetail(session.content, row, session.mappings, catalog, say)}>
                <td>{say('EST_WIZ_ROW_CAPTION', { row: row.row, label: row.label.trim() || say('EST_NO_PART_NUMBER') })}<State session={session} state={session.partStates[key] ?? ''} /></td>
                <td class="imports__muted">{carriedText(session.content, row, session.mappings, catalog, say)}</td>
                <td>
                  <select class="input" value={answer} data-testid={`estimate-answer-${key}`}
                    onChange={(event) => { session.setAnswer('parts', key, (event.target as HTMLSelectElement).value); changed(); }}>
                    <option value="" />
                    {parts.filter((part) => (taken.get(part.toLowerCase()) ?? key) === key).map((part) => <option key={part} value={part}>{part}</option>)}
                    <option value={PROJECT_LEVEL}>{say('EST_WIZ_PROJECT_LEVEL')}</option>
                    <option value={IGNORE}>{say('EST_WIZ_IGNORE')}</option>
                  </select>
                </td>
              </tr>
            );
          })}
          {found.map(({ row, part }) => (
            <tr key={`found-${row.row}`}>
              <td>{say('EST_WIZ_ROW_CAPTION', { row: row.row, label: row.label })}<State session={session} state="same" /></td>
              <td class="imports__muted">{say('EST_WIZ_LOCKED')}</td>
              <td>{part}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** F-IMP-10: the project step that receives the costs without part of a column mapped to a step of the parts. */
export function StepsScreen({ session, changed, newType }: ScreenProps): JSX.Element {
  const { say } = session.setup;
  const names = session.projectNames;
  if (session.stepsAsked.length === 0) return <p>{say('EST_WIZ_EMPTY_STEPS')}</p>;
  return (
    <div class="imports__scroll">
      {names.length === 0 && <p class="imports__muted">{say('EST_WIZ_NO_STEP')}</p>}
      <table class="table" data-testid="estimate-steps">
        <thead><tr><th>{say('EST_WIZ_HEAD_COLS')}</th><th>{say('EST_WIZ_HEAD_TYPES')}</th><th>{say('EST_WIZ_HEAD_STEPS')}</th><th /></tr></thead>
        <tbody>
          {session.stepsAsked.map((question, at) => (
            <tr key={question.key}>
              <td>{question.label}<State session={session} state={session.stepStates[question.key] ?? ''} /></td>
              <td>{question.typeName}</td>
              <td>
                <select class="input" value={session.steps[question.key] ?? ''} data-testid={`estimate-step-${at}`}
                  onChange={(event) => { session.setAnswer('steps', question.key, (event.target as HTMLSelectElement).value); changed(); }}>
                  <option value="" />
                  {projectTypeChoices(names, question.typeName, NO_ACTIVITY).map((choice) => <option key={choice} value={choice}>{choice === NO_ACTIVITY ? say('EST_WIZ_NO_ACTIVITY') : choice}</option>)}
                </select>
              </td>
              <td>{newType && <Button size="sm" onClick={() => newType(question.key)}>{say('EST_WIZ_NEW_TYPE')}</Button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
