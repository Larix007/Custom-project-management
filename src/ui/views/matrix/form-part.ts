// C-SCH-39: `matrix.columns`, read-only lines of the window of a line (a PN
// Level): the columns of its schedule the form cannot type - what comes from
// another record (the description of the part, the country of the future
// supplier) or is computed (the demand of the year, the cost of the first
// future source). The SAME catalogue and derivations as the grid: the
// section of the pack names the codes of the columns (its keys).
import { matrixContext, matrixOptions } from '../../../application/matrix/context';
import { roleAmountCurrency } from '../../../application/matrix/derivations';
import { buildMatrix } from '../../../application/matrix/model';
import type { FormInfoLine, FormPart } from '../../../application/plugins/form-parts';
import { contextOf } from '../../../application/work/context';
import { columnByCode } from '../../../domain/matrix/columns';
import { defaultState } from '../../../domain/matrix/view-state';
import type { Rec } from '../../../domain/model/records';
import type { App } from '../../shell/app-model';
import { fixedId, matrixColumns, matrixWords } from './columns';

/** What the columns `codes` of the schedule of its level show for one line; nothing when the level has no schedule. */
export function lineColumnLines(app: App, entity: string, record: Rec, codes: readonly string[]): FormInfoLine[] {
  const level = contextOf(app.ws)?.levels.find((candidate) => candidate.entity === entity);
  // The sheet whose rows are the lines of that level (a view that names no sheet would read the first one).
  const sheet = level ? matrixOptions(app.ws)?.sheets.find((candidate) => candidate.level.toUpperCase() === level.key.toUpperCase()) : undefined;
  const ctx = level && sheet ? matrixContext(app.ws, { level: level.key, options: { sheet: sheet.id } }) : undefined;
  if (!level || !ctx || codes.length === 0) return [];
  const projectId = ctx.root ? record.id : level.parentField ? String(record[level.parentField] ?? '') : '';
  const words = matrixWords(app);
  const model = buildMatrix(ctx, { ...defaultState(ctx.options, ctx.sheet), layout: [...codes], scope: 'project' }, words, { projectId });
  const row = model.rows.find((candidate) => candidate.id === record.id);
  if (!row) return [];
  const columns = matrixColumns(app, model, words).columns;
  const lines: FormInfoLine[] = [];
  for (const code of codes) {
    const column = columns.find((candidate) => candidate.id === fixedId(code));
    if (!column) continue;
    const text = column.text?.(row) ?? '';
    // R-SCH-136: an amount of a sourcing line reads with the currency of that line ("12.5 USD").
    const fixed = columnByCode(ctx.options, code);
    const currency = text !== '' && fixed ? roleAmountCurrency(ctx, fixed, row) : '';
    lines.push({ key: code, label: column.title, value: currency === '' ? text : `${text} ${currency}` });
  }
  return lines;
}

let last: { key: string; lines: FormInfoLine[] } | undefined;
const watched = new WeakSet<App>();

export const lineColumnsPart: FormPart<App> = {
  info(app, input, keys) {
    if (!input.record || !keys) return [];
    // The lines are those of the record as saved: read once per state of the data, not at every key typed in the form.
    if (!watched.has(app)) {
      watched.add(app);
      app.ws.store.subscribe(() => { last = undefined; });
      app.ws.config.subscribe(() => { last = undefined; });
    }
    const key = `${input.entity}|${input.record.id}|${keys.join(',')}`;
    if (last?.key !== key) last = { key, lines: lineColumnLines(app, input.entity, input.record, keys) };
    return last.lines;
  },
};
