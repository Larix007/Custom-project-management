// The cells of a pivot view the draft of the baseline owns (Tracker
// Bmx_BaselineEdit; F-BUD-33, R-BUD-82): the lines of the snapshot scenario,
// month by month, while a revision is open and no chosen version is on
// display. The grid asks this extension before it locks them.
import { clean } from '../../domain/util/text';
import type { CellExtension } from '../budget/extensions';
import { rowPlace, type PivotModel, type PivotRow } from '../budget/pivot-model';
import { versionContext } from './context';
import { baselineCellText, draftState, typeDraft } from './draft';

const chosenOf = (model: PivotModel): number => (/^\d+$/.test(model.version.shown) ? Number(model.version.shown) : 0);

export interface VersionHost { inform(text: string): void }

export function draftExtension(host: VersionHost): CellExtension {
  const isLine = (model: PivotModel, row: PivotRow, index: number): boolean => row.nature === 'snapshot' && row.role === 'direct' && row.dims !== null && model.columns[index]?.kind === 'month';
  return {
    id: 'budget-versions',
    takes(services, model, row, index) {
      if (!isLine(model, row, index) || model.readOnly || model.display?.converted === true) return undefined;
      const v = versionContext(services);
      if (!v) return undefined;
      // The line of the adjustments is taken from the computed scenario: never typed.
      if (v.rules.category !== '' && v.rules.adjustment !== '' && clean(row.dims?.[v.rules.category]).toUpperCase() === v.rules.adjustment.toUpperCase()) return undefined;
      const chosen = chosenOf(model);
      const state = draftState(services, model.projectId, chosen === 0 ? 0 : chosen);
      // The draft on display by its own number is the active version: it takes amounts.
      const shownDraft = chosen === 0 || chosen === state.draft;
      return state.draft > 0 && shownDraft ? { hint: baselineCellText(services, model.projectId, 0, true) } : undefined;
    },
    typed(services, model, inputs, others) {
      const outcome = typeDraft(services, model.projectId, inputs.map((input) => ({
        dims: input.row.dims ?? undefined, month: model.columns[input.index]?.start ?? null, typed: input.value === null ? '' : { cents: input.value }, label: rowPlace(model, input.row),
      })), { others });
      return outcome.kind === 'refused' ? inputs.map((input) => ({ rowId: input.row.id, column: input.index, reason: outcome.message })) : [];
    },
    opened(services, model, row, index) {
      if (row.nature !== 'snapshot' || !model.columns[index]) return false;
      host.inform(baselineCellText(services, model.projectId, chosenOf(model), isLine(model, row, index)));
      return true;
    },
  };
}
