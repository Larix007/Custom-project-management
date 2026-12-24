// The commands of the agenda (F-PLN-55): postpone the follow-up of the line
// selected in the agenda. Offered in the palette and bound like any command.
import type { Command } from '../../../application/commands';
import { agendaOptions } from '../../../application/agenda/agenda';
import type { App } from '../../shell/app-model';
import { agendaUi } from './state';

export function agendaCommands(app: App): Command[] {
  return [{
    id: 'agenda.postpone', label: () => app.t('agenda.postpone'), writes: true, group: 'agenda', hidden: !agendaOptions(app.ws),
    enabled: () => (agendaUi.get().selected ? true : app.t('agenda.postpone.select')),
    run: () => { agendaUi.set({ ...agendaUi.get(), postpone: agendaUi.get().selected }); },
  }];
}
