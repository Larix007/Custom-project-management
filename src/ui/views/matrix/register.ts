// The matrix views (rows = the lines of a level; fixed columns from the
// records that own them; one column per type of work item under the band of
// its stage): the kind "matrix" of the views a pack declares.
import type { Register } from '../../shell/plugins';
import { batchCommands, BatchOverlay } from './batch-command';
import { lineColumnsPart } from './form-part';
import { MatrixView } from './MatrixView';
import { matrixCommands } from './show';
import './matrix.css';
import { MATRIX_OPTION_SCHEMA } from '../../../domain/matrix/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('matrix', MATRIX_OPTION_SCHEMA);
  plugins.views.register('matrix', MatrixView);
  plugins.formParts.register('matrix.columns', lineColumnsPart);
  plugins.commands.register('matrix', matrixCommands);
  plugins.commands.register('matrix.batch', batchCommands);
  plugins.overlays.register('matrix.batch', BatchOverlay);
};
