// The gestures of the history as the interface runs them: undo one entry
// (saying which later ones depend on it), undo up to an entry, redo one, and
// the note that offers "Undo" after every write.
import type { ChangeSet, GestureInfo, UndoResult } from '../../domain/model/records';
import { recordTitle } from '../../domain/records';
import { boundedLines } from '../kit/notify-rules';
import type { App } from './app-model';
import { exactTime, noteToAdopt, shownValue, systemEntriesTaken, toastsWrite, type ValueContext } from './history-model';
import { writeDetail } from './write-note';

const BLOCKERS_SHOWN = 6;

function gestureLines(app: App, gestures: readonly GestureInfo[]): string {
  const lines = gestures.map((gesture) => `• ${app.gestureName(gesture.label)}${gesture.at ? ` (${[gesture.by, exactTime(gesture.at)].filter(Boolean).join(', ')})` : ''}`);
  return boundedLines(lines, BLOCKERS_SHOWN, (count) => app.t('history.andMore', { count })).join('\n');
}

/**
 * The line "done - Undo" of a write, and the line that follows an undo or a redo, share one place: the
 * next one replaces it. Answering the questions of a guide or typing cells one after the other never
 * stacks notes, and no "Undo" stays on screen for a gesture that is no longer the last.
 */
export const WRITE_NOTES = 'write';

/** Says how a step of the history ended: one line when it worked, the reason when it was refused. */
function told(app: App, result: UndoResult, direction: 'undo' | 'redo', back?: () => void): boolean {
  const { t, notifier } = app;
  if (!result.ok) {
    void notifier.inform(app.say(result.refusal), { level: 'warning' });
    return false;
  }
  const count = result.gestures?.length ?? 1;
  if (count === 0) return true;
  const text = count > 1 ? t(direction === 'undo' ? 'history.undoneMany' : 'history.redoneMany', { count })
    : t(direction === 'undo' ? 'undo.done' : 'redo.done', { label: app.gestureName(result.gesture.label) });
  notifier.note(text, { group: WRITE_NOTES, ...(back ? { action: { label: t(direction === 'undo' ? 'shell.redo' : 'shell.undo'), run: back } } : {}) });
  return true;
}

/**
 * HISTORY-PANEL-UNDOES-SEED-WITHOUT-WARNING: before the panel undoes what the application wrote itself (the
 * delivered data), it says so, names the entries and counts their records; nothing is undone without a yes.
 */
async function systemAgreed(app: App, id: string, range: 'only' | 'downTo' | 'above'): Promise<boolean> {
  const system = systemEntriesTaken(app.ws.store.undoStack(), id, range);
  if (system.length === 0) return true;
  const records = system.reduce((sum, gesture) => sum + (gesture.records ?? 0), 0);
  return app.notifier.confirm(app.t('history.systemUndo', { list: gestureLines(app, system), count: records }), {
    title: app.t('history.systemTitle'), destructive: true, yes: app.t('history.systemYes'), no: app.t('kit.cancel'),
  });
}

/**
 * One entry alone, in either direction. When other gestures wrote the same
 * data the step is refused; they are named and the user may take them along.
 */
async function stepOnly(app: App, id: string, direction: 'undo' | 'redo'): Promise<boolean> {
  const { t, notifier, ws } = app;
  const step = (cascade: boolean): UndoResult => (direction === 'undo' ? ws.store.undoOnly(id, { cascade }) : ws.store.redoOnly(id, { cascade }));
  if (direction === 'undo' && !(await systemAgreed(app, id, 'only'))) return false;
  let result = step(false);
  const blocked = direction === 'undo' ? 'UNDO_BLOCKED' : 'REDO_BLOCKED';
  if (!result.ok && result.refusal.code === blocked && result.blockers && result.blockers.length > 0) {
    const yes = await notifier.confirm(
      t(direction === 'undo' ? 'history.blockedUndo' : 'history.blockedRedo', { label: app.gestureName(result.gesture?.label ?? ''), list: gestureLines(app, result.blockers) }),
      { title: t('history.blockedTitle'), yes: t(direction === 'undo' ? 'history.blockedYesUndo' : 'history.blockedYesRedo'), no: t('kit.cancel') },
    );
    if (!yes) return false;
    result = step(true);
  }
  const single = result.ok && (result.gestures?.length ?? 1) === 1;
  return told(app, result, direction, single ? () => void stepOnly(app, id, direction === 'undo' ? 'redo' : 'undo') : undefined);
}

/** "Annuler seulement ceci". */
export function undoEntry(app: App, id: string): Promise<boolean> {
  return stepOnly(app, id, 'undo');
}

/** "Rétablir" on an undone line. */
export function redoEntry(app: App, id: string): Promise<boolean> {
  return stepOnly(app, id, 'redo');
}

/** "Annuler jusqu'ici" (the entry included) and "Revenir à ce point" (the entry kept): one step, all or nothing. */
export async function undoUpTo(app: App, id: string, inclusive: boolean): Promise<boolean> {
  if (!(await systemAgreed(app, id, inclusive ? 'downTo' : 'above'))) return false;
  return told(app, app.ws.store.undoTo(id, { inclusive }), 'undo');
}

/** How the history words a value: by the lists, the references and the preferences of the user in use. */
export function valueContext(app: App): ValueContext {
  const { t, ws } = app;
  const formats = app.formats();
  return {
    lists: ws.lists, kinds: (kind) => app.plugins.fieldKinds.get(kind), yes: t('common.yes'), no: t('common.no'),
    // Dates and numbers as the user in use reads them.
    group: formats.group, decimal: formats.decimal, date: formats.date,
    refLabel: (field, id) => app.refLabel(field, id), empty: t('history.emptyValue'),
  };
}

/** The name of a write and what it changed: "Modification : Tâche - Plan de tests · Prédécesseurs : ...". */
function writeText(app: App, change: ChangeSet): string {
  const { ws, t } = app;
  const values = valueContext(app);
  const detail = writeDetail(change, {
    entityDef: (entity) => ws.store.entityDef(entity), value: (field, value) => shownValue(field, value, { ...values, empty: '' }),
    title: (def, rec) => recordTitle(def, rec, ws.store), records: (count) => t('history.records', { count }),
    fieldValue: (field, value) => t('history.fieldValue', { field, value }),
  });
  return detail === '' ? change.gesture.label : `${change.gesture.label} — ${detail}`;
}

/**
 * After every write of the user, one line with "Undo" (architecture § 8 bis A).
 * The screen that made the gesture may already say it in its own words: its
 * note is then kept and only given the way back.
 */
export function followWrites(app: App): () => void {
  const { notifier, ws, t } = app;
  return ws.store.subscribe((change: ChangeSet) => {
    if (!toastsWrite(change)) return;
    const id = change.historyId!;
    const before = notifier.notes().reduce((max, note) => Math.max(max, note.id), 0);
    const action = { label: t('shell.undo'), run: () => void undoEntry(app, id) };
    const text = writeText(app, change);
    // Once the gesture is over: the notes it raised itself are known.
    setTimeout(() => {
      // Undone in the meantime (a refused gesture rolled back, a quick Ctrl+Z): nothing to offer.
      if (!ws.store.undoStack().some((gesture) => gesture.id === id)) return;
      const adopt = noteToAdopt(notifier.notes(), before);
      if (adopt === 'none') return;
      notifier.note(adopt ? adopt.text : text, { level: adopt?.level, action, group: WRITE_NOTES });
    }, 0);
  });
}
