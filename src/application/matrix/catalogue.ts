// Use cases on what the headers of a matrix stand for: the colour of a stage
// (F-SMX-34), the stage of a type (F-SMX-35), the colour of a family of fixed
// columns (R-SMX-37). One gesture each; the views follow by themselves.
import { matrixRefusal } from '../../domain/matrix/messages';
import { MATRIX_FEATURE, type MatrixOptions } from '../../domain/matrix/options';
import { ok, refused, type GestureInfo, type Result } from '../../domain/model/records';
import { clean } from '../../domain/util/text';
import { matrixOptions, type MatrixContext } from './context';

const COLOR = /^#[0-9a-f]{6}$/i;

/** C-SMX-28: a colour reads #RRGGBB. */
export function readColor(value: unknown): Result<string> {
  const text = clean(value);
  return COLOR.test(text) ? ok(text.toUpperCase()) : refused(matrixRefusal('MX_COLOR', { value: text }));
}

/** F-SMX-34: the colour of the headers of a stage; empty = the default colour again. */
export function setStageColor(ctx: MatrixContext, stageId: string, color: unknown, gesture: GestureInfo): Result<void> {
  const stages = ctx.work.options.stages;
  if (!stages?.fields.color || !ctx.work.reader.table(stages.entity).get(stageId)) return refused(matrixRefusal('MX_STAGE_UNKNOWN'));
  const read = clean(color) === '' ? ok<string | null>(null) : readColor(color);
  if (!read.ok) return read;
  return ctx.services.store.tryTx(gesture, (w) => void w.update(stages.entity, stageId, { [stages.fields.color!]: read.value }));
}

/** F-SMX-35: moves a type to another stage ("" = no stage): its column follows. */
export function setTypeStage(ctx: MatrixContext, typeId: string, stageId: string, gesture: GestureInfo): Result<void> {
  const types = ctx.work.options.types;
  const stages = ctx.work.options.stages;
  if (!types?.fields.stage || !stages) return refused(matrixRefusal('MX_STAGE_UNKNOWN'));
  if (stageId !== '' && !ctx.work.reader.table(stages.entity).get(stageId)) return refused(matrixRefusal('MX_STAGE_UNKNOWN'));
  return ctx.services.store.tryTx(gesture, (w) => void w.update(types.entity, typeId, { [types.fields.stage!]: stageId === '' ? null : stageId }));
}

/**
 * Changes options of the feature in the workspace (the catalogue of columns, the defaults of a sheet, the
 * colours of the families - R-SMX-37 -, the modes, the thresholds): an override of the pack, one gesture, undone like any other.
 */
export function changeMatrixOptions(ctx: MatrixContext, patch: Partial<MatrixOptions>, gesture: GestureInfo): Result<void> {
  return ctx.services.config.updateOverrides((draft) => {
    draft.features = { ...draft.features, [MATRIX_FEATURE]: { ...draft.features?.[MATRIX_FEATURE], ...(patch as Record<string, unknown>) } };
  }, gesture);
}

/** R-SMX-37: the colour of the headers of a family of fixed columns. */
export function setFamilyColor(ctx: MatrixContext, family: string, color: unknown, gesture: GestureInfo): Result<void> {
  const read = readColor(color);
  if (!read.ok) return read;
  // The families of the workspace, without the colours a user's own settings put over them (C-DAT-04..08).
  const families = matrixOptions(ctx.services)?.families ?? ctx.options.families;
  return changeMatrixOptions(ctx, { families: families.map((candidate) => (candidate.key === family ? { ...candidate, color: read.value } : candidate)) }, gesture);
}

/** F-SMX-09: the columns a sheet shows when a view holds none of its own. */
export function setSheetDefaults(ctx: MatrixContext, codes: readonly string[], gesture: GestureInfo): Result<void> {
  return changeMatrixOptions(ctx, { sheets: ctx.options.sheets.map((sheet) => (sheet.id === ctx.sheet.id ? { ...sheet, defaults: [...codes] } : sheet)) }, gesture);
}
