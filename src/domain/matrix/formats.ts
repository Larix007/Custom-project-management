// The conditional format of a cell of the matrix (R-SMX-35): the state it
// shows first - done, cancelled, missing, no text, default value -, then, for
// a date in a mode that colours deadlines, late or soon relative to today.
import { addDays, compareDates, parseDate, type IsoDate } from '../util/dates';
import type { Shown } from './cells';
import type { MatrixMode, StateKey, StateLook } from './options';

/** R-SMX-35, C-SMX-44: a date before today is late; from today to today + `soonDays` it is soon. */
export function deadlineState(date: IsoDate, today: IsoDate, soonDays: number): 'late' | 'soon' | undefined {
  if (compareDates(date, today) < 0) return 'late';
  return compareDates(date, addDays(today, soonDays)) <= 0 ? 'soon' : undefined;
}

/** The state that paints a cell; undefined for a plain one. */
export function cellState(shown: Shown, mode: Pick<MatrixMode, 'noDeadlineColors'>, today: IsoDate, soonDays: number): StateKey | undefined {
  if (shown.state) return shown.state;
  if (!shown.date || mode.noDeadlineColors || typeof shown.value !== 'string') return undefined;
  const date = parseDate(shown.value);
  return date ? deadlineState(date, today, soonDays) : undefined;
}

export function lookOf(looks: Partial<Record<StateKey, StateLook>>, state: StateKey | undefined): StateLook | undefined {
  return state ? looks[state] : undefined;
}
