// The checkpoints feature of the interface, for both kinds: the view of the
// derived checkpoints (kind "checkpoints", Tracker "Milestones") with the
// editor of their templates, and the approval gates — board (kind "gates"),
// strip of the project header, drawer — plus one dashboard widget for each.
import type { Register } from '../../shell/plugins';
import './checkpoints.css';
import { checkpointCommands } from './commands';
import { CheckpointOverlays } from './GateDrawer';
import { GatesBoard, GateStrip } from './GatesBoard';
import { MilestonesView } from './MilestonesView';
import { CheckpointsWidget, GatesWidget } from './widgets';
import { CHECKPOINT_OPTION_SCHEMA } from '../../../domain/checkpoints/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('checkpoints', CHECKPOINT_OPTION_SCHEMA);
  plugins.views.register('checkpoints', MilestonesView);
  plugins.views.register('gates', GatesBoard);
  plugins.projectStrips.register('checkpoints.gates', GateStrip);
  plugins.overlays.register('checkpoints.overlays', CheckpointOverlays);
  plugins.commands.register('checkpoints', checkpointCommands);
  plugins.widgets.register('checkpoints', { title: 'widget.checkpoints', component: CheckpointsWidget, size: { columns: 6, rows: 2 } });
  plugins.widgets.register('gates', { title: 'widget.gates', component: GatesWidget, size: { columns: 4, rows: 2 } });
};
