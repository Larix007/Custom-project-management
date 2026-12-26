// Which channel carries a message (R-APP-39): a discreet note for a gesture
// that succeeded, a dialog for a short message or question, the copyable
// report window for anything long.

/** Thresholds of the Tracker (C-APP-25). */
export const LONG_QUESTION_LINES = 8;
export const LONG_QUESTION_CHARS = 400;
export const DIALOG_TEXT_LIMIT = 1000;
export const NOTE_LIMIT = 250;

export type MessageKind = 'message' | 'question';
export type MessageChannel = 'dialog' | 'report';

export function lineCount(text: string): number {
  return text.length === 0 ? 0 : text.split('\n').length;
}

/** A question of more than 8 lines or 400 characters, a message of more than 1000 characters: the report window. */
export function messageChannel(kind: MessageKind, text: string): MessageChannel {
  if (kind === 'question') {
    return lineCount(text) > LONG_QUESTION_LINES || text.length > LONG_QUESTION_CHARS ? 'report' : 'dialog';
  }
  return text.length > DIALOG_TEXT_LIMIT ? 'report' : 'dialog';
}

/** A discreet note is one line, cut at 250 characters. */
export function noteText(text: string): string {
  const line = text.replace(/\s*\n\s*/g, ' ').trim();
  return line.length > NOTE_LIMIT ? `${line.slice(0, NOTE_LIMIT - 1)}…` : line;
}

/** At most `max` lines, then "… and N more" (R-APP-69: bounded lists of examples). */
export function boundedLines(lines: readonly string[], max: number, more: (count: number) => string): string[] {
  if (lines.length <= max) return lines.slice();
  return [...lines.slice(0, max), more(lines.length - max)];
}

/** Distance between the notes and the edge of the window they stand by. */
export const NOTE_EDGE = 20;
/** The same in a narrow window, where the notes stand above the rail (overlays.css). */
export const NOTE_EDGE_NARROW = 64;
export const NOTE_GAP = 8;

/**
 * The room the page leaves under itself while notes show at the bottom of the
 * window: their height, the margin under them and a gap above, so that a note
 * never covers the last row of a view (the scroll bar of the Gantt, the last
 * milestone). Notes shown at the top take no room at the bottom.
 */
export function noteRoom(position: string, notesHeight: number): number {
  if (position === 'top' || notesHeight <= 0) return 0;
  return Math.ceil(notesHeight) + NOTE_EDGE + NOTE_GAP;
}

/**
 * True when the notes stand at the bottom of the window as it is now: a style may move them elsewhere
 * (to the top while a dialog is open, beside a side panel that keeps buttons at its foot), and they
 * then take no room under the page. `notesBottom` and `windowHeight` are measured, in pixels.
 */
export function notesAtBottom(windowHeight: number, notesBottom: number): boolean {
  return windowHeight - notesBottom <= NOTE_EDGE_NARROW + 1;
}

/** The most notes shown at once: an older one leaves when a fourth comes. */
export const MAX_NOTES = 3;

export interface QueuedNote { id: number; text: string; group?: string }

/**
 * The notes shown once a new one comes, the newest last. A note takes the place of the one that says
 * the same text (a gesture repeated does not pile notes up) and of the one of its group (the line
 * "done - Undo" of a write is one line: the next write replaces it, so the answers of a guide or the
 * cells typed one after the other never stack). The rest is kept, the oldest leaving beyond `max`.
 */
export function queueNote<N extends QueuedNote>(shown: readonly N[], note: N, max: number = MAX_NOTES): N[] {
  const kept = shown.filter((other) => other.text !== note.text && (note.group === undefined || other.group !== note.group));
  return [...kept.slice(kept.length - Math.max(0, max - 1)), note];
}
