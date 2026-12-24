// What the agenda feature shares between its view, its commands and its
// dialog: the line selected, the follow-up to postpone. `servicesOf` gives
// the use cases the workspace of the interface.
import type { AgendaServices, AgendaTarget } from '../../../application/agenda/agenda';
import type { IsoDate } from '../../../domain/util/dates';
import type { App } from '../../shell/app-model';

export interface PostponeRequest { target: AgendaTarget; label: string; current: IsoDate | null }
export interface AgendaUiState {
  /** The line of the agenda the commands act on. */
  selected?: PostponeRequest;
  /** The follow-up dialog, open on a line. */
  postpone?: PostponeRequest;
}

let state: AgendaUiState = {};
const listeners = new Set<() => void>();

export const agendaUi = {
  get: (): AgendaUiState => state,
  set(next: AgendaUiState): void {
    state = next;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
};

export function servicesOf(app: App): AgendaServices {
  const { store, config, settings, lists, clock, user } = app.ws;
  return { store, config, settings, lists, clock, user };
}

/** Who "my items" are those of: the profile of this device. */
export const meOf = (app: App): string => app.personal.profiles.current().name;
