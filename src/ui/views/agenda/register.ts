// The agenda feature of the interface: its view (kind "agenda"), its
// follow-up dialog, its command and its two dashboard widgets.
import type { Register } from '../../shell/plugins';
import { AgendaView } from './AgendaView';
import './agenda.css';
import { agendaCommands } from './commands';
import { followUpPart } from './form-part';
import { AgendaDialogs } from './PostponeDialog';
import { AgendaCountsWidget, AgendaWidget } from './widgets';
import { AGENDA_OPTION_SCHEMA } from '../../../domain/agenda/option-schema';

export const register: Register = (plugins) => {
  plugins.optionSchemas.register('agenda', AGENDA_OPTION_SCHEMA);
  plugins.views.register('agenda', AgendaView);
  plugins.overlays.register('agenda.dialogs', AgendaDialogs);
  plugins.commands.register('agenda', agendaCommands);
  // The questions of a follow-up date, for the windows of the pack that name them (`features.forms`).
  plugins.formParts.register('agenda.followUp', followUpPart);
  plugins.widgets.register('agenda', { title: 'widget.agenda', component: AgendaWidget, size: { columns: 6, rows: 2 } });
  plugins.widgets.register('agendaCounts', { title: 'widget.agendaCounts', component: AgendaCountsWidget, size: { columns: 4, rows: 2 } });
};
