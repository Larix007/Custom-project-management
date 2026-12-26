// The variance feature of the interface: the derived multi-section report
// (view kind "report": any pack shows one; the Tracker calls it "Budget
// Variance"), its windows, its commands and its dashboard widgets.
import type { Register } from '../../shell/plugins';
import { varianceCommands } from './commands';
import { commentPart } from './form-parts';
import { VarianceOverlays } from './Dialogs';
import { ReportView } from './ReportView';
import './variance.css';
import { BarsWidget, CurveWidget, IndicatorsWidget } from './widgets';
import { VARIANCE_OPTION_SCHEMA } from '../../../domain/variance/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('variance', VARIANCE_OPTION_SCHEMA);
  plugins.views.register('report', ReportView);
  plugins.formParts.register('variance.comment', commentPart);
  plugins.overlays.register('variance.dialogs', VarianceOverlays);
  plugins.commands.register('variance', varianceCommands);
  plugins.widgets.register('variance.sCurve', { title: 'variance.widget.sCurve', component: CurveWidget, size: { columns: 6, rows: 3 }, scopes: ['project'] });
  plugins.widgets.register('variance.bars', { title: 'variance.widget.bars', component: BarsWidget, size: { columns: 6, rows: 3 }, scopes: ['project'] });
  plugins.widgets.register('variance.indicators', { title: 'variance.widget.indicators', component: IndicatorsWidget, size: { columns: 4, rows: 2 }, scopes: ['project'] });
};
