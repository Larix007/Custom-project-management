// The matrix reads the workspace through the context of the work rules plus
// its own options (`features.matrix`), as the workspace changed them.
import { readMatrixOptions, MATRIX_FEATURE, sheetOf, type MatrixOptions, type MatrixSheet } from '../../domain/matrix/options';
import type { Reader } from '../../domain/model/reading';
import { familiesWithSettings, stateFromSettings, type StoredSetting } from '../../domain/matrix/settings';
import type { LevelDef, ViewDef } from '../../domain/model/schema';
import { levelByKey, type WorkContext } from '../../domain/work/model';
import { contextOf, type WorkServices } from '../work/context';

export type MatrixServices = WorkServices;

export interface MatrixContext {
  services: MatrixServices;
  work: WorkContext;
  options: MatrixOptions;
  sheet: MatrixSheet;
  level: LevelDef;
  /** True when the rows are the records of the first level (a project has no line above it). */
  root: boolean;
}

export function matrixOptions(services: Pick<MatrixServices, 'config'>): MatrixOptions | undefined {
  return readMatrixOptions(services.config.feature<unknown>(MATRIX_FEATURE));
}

/** The stored value of a setting, undefined while it follows its default. */
export const storedSetting = (services: Pick<MatrixServices, 'settings'>): StoredSetting =>
  (key) => (services.settings.isStored(key) ? services.settings.get(key) : undefined);

/**
 * C-DAT-03, C-DAT-09..11, C-DAT-20..26: the state a view of the sheet starts from while the user has arranged
 * nothing - what the settings of the pack say (columns, hidden stages, modes, the named view last applied).
 */
export function initialMatrixState(ctx: MatrixContext): Record<string, unknown> | undefined {
  return stateFromSettings(ctx.options, ctx.sheet, storedSetting(ctx.services), (entity, id) => ctx.work.reader.table(entity).get(id));
}

/** The context of a matrix view: undefined when the pack has no work items, no such sheet or no such level. */
export function matrixContext(services: MatrixServices, view: Pick<ViewDef, 'options' | 'level'>, reader: Reader = services.store): MatrixContext | undefined {
  const work = contextOf(services, reader);
  const delivered = matrixOptions(services);
  if (!work || !delivered) return undefined;
  // C-DAT-04..08: the colour a user chose for a family of columns comes over the colour of the workspace.
  const options = { ...delivered, families: familiesWithSettings(delivered, storedSetting(services)) };
  const sheet = sheetOf(options, view.options?.sheet) ?? options.sheets.find((candidate) => candidate.level === view.level);
  const level = sheet ? levelByKey(work, sheet.level) : undefined;
  if (!sheet || !level) return undefined;
  return { services, work, options, sheet, level, root: work.levels[0]?.key === level.key };
}

/** The same context reading through the writer of a transaction. */
export function withReader(ctx: MatrixContext, reader: Reader): MatrixContext {
  return { ...ctx, work: contextOf(ctx.services, reader)! };
}
