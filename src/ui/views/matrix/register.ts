// The matrix views (rows = the lines of a level; fixed columns from the
// records that own them; one column per type of work item under the band of
// its stage): the kind "matrix" of the views a pack declares.
import type { Register } from '../../shell/plugins';
import { MatrixView } from './MatrixView';
import './matrix.css';

export const register: Register = (plugins) => {
  plugins.views.register('matrix', MatrixView);
};
