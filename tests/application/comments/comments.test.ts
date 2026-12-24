import { describe, expect, it } from 'vitest';
import { addComment, editComment, recordComments, recordHistory, removeComment } from '../../../src/application/comments/comments';
import { createRecord, updateRecord } from '../../../src/application/records/actions';
import { commentCount, MAX_COMMENT_LENGTH } from '../../../src/domain/comments/comments';
import { COMMENT_ENTITY } from '../../../src/domain/model/kernel';
import { MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack as TRACKER_PACK } from '../../../src/packs/tracker';
import { openWorkspace } from '../../support/workspace';

async function open(pack = GENERIC_PACK, who = { name: 'alex' }) {
  let tick = 0;
  // Each gesture gets its own instant, so that the order of the comments and of the history is the order written.
  // Adapted with the documents lot: the minutes follow the seconds, so that the instants keep growing past the sixtieth
  // reading (opening the generic pack reads the clock once per delivered list value, and it delivers more of them).
  const two = (n: number): string => String(n % 60).padStart(2, '0');
  const clock = (): string => { const n = tick++; return `2026-12-24T10:${two(Math.floor(n / 60))}:${two(n)}Z`; };
  const ws = await openWorkspace({ pack, adapter: new MemoryAdapter(), user: () => who.name, debounceMs: 0, clock });
  return { ws, who };
}

describe('comments on any record', () => {
  it('a comment is added on a record of any kind, signed, and is one gesture of the history', async () => {
    const { ws } = await open();
    createRecord(ws.store, 'project', { name: 'Site web', code: 'WEB' });
    const task = createRecord(ws.store, 'workItem', { project: 'P001', title: 'Maquette' });
    if (!task.ok) throw new Error('task refused');
    const before = ws.store.exportHistory().undo.length;
    const first = addComment(ws, 'workItem', task.value.id, '  Attendre le brief\r\nde la direction  ', 'Comment');
    expect(first.ok && first.value).toMatchObject({ entity: 'workItem', record: task.value.id, text: 'Attendre le brief\nde la direction', author: 'alex' });
    expect(addComment(ws, 'project', 'P001', 'Lancement validé', 'Comment').ok).toBe(true);
    expect(ws.store.exportHistory().undo.length).toBe(before + 2);
    expect(recordComments(ws, 'workItem', task.value.id).map((comment) => comment.text)).toEqual(['Attendre le brief\nde la direction']);
    expect(recordComments(ws, 'project', 'P001').map((comment) => comment.author)).toEqual(['alex']);
    expect(commentCount(ws.store, 'workItem', task.value.id)).toBe(1);
    // Undo takes the comment away, redo brings it back.
    ws.store.undo();
    expect(recordComments(ws, 'project', 'P001')).toEqual([]);
    ws.store.redo();
    expect(recordComments(ws, 'project', 'P001')).toHaveLength(1);
    await ws.persistence?.stop();
  });

  it('refuses an empty text, a text too long and a record that does not exist, and writes nothing', async () => {
    const { ws } = await open();
    createRecord(ws.store, 'project', { name: 'Site web', code: 'WEB' });
    const before = ws.store.exportHistory().undo.length;
    expect(addComment(ws, 'project', 'P001', '   \n ', 'Comment')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_EMPTY' } });
    expect(addComment(ws, 'project', 'P001', 'x'.repeat(MAX_COMMENT_LENGTH + 1), 'Comment')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_TOO_LONG' } });
    expect(addComment(ws, 'project', 'P999', 'Bonjour', 'Comment')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_NO_RECORD' } });
    expect(addComment(ws, 'nothing', 'P001', 'Bonjour', 'Comment')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_NO_RECORD' } });
    expect(ws.store.table(COMMENT_ENTITY).count()).toBe(0);
    expect(ws.store.exportHistory().undo.length).toBe(before);
    await ws.persistence?.stop();
  });

  it('only its author changes or removes a comment; each is one gesture, undone like any other', async () => {
    const { ws, who } = await open();
    createRecord(ws.store, 'project', { name: 'Site web', code: 'WEB' });
    const added = addComment(ws, 'project', 'P001', 'Premier jet', 'Comment');
    if (!added.ok) throw new Error('comment refused');
    who.name = 'sam';
    expect(editComment(ws, added.value.id, 'Autre', 'Edit')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_NOT_YOURS', params: { author: 'alex' } } });
    expect(removeComment(ws, added.value.id, 'Remove')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_NOT_YOURS' } });
    who.name = 'alex';
    const before = ws.store.exportHistory().undo.length;
    expect(editComment(ws, added.value.id, 'Premier jet', 'Edit').ok).toBe(true);
    expect(ws.store.exportHistory().undo.length).toBe(before); // same text: nothing written
    expect(editComment(ws, added.value.id, 'Version relue', 'Edit').ok).toBe(true);
    expect(recordComments(ws, 'project', 'P001')[0]).toMatchObject({ text: 'Version relue' });
    expect(recordComments(ws, 'project', 'P001')[0]!.editedAt).not.toBeNull();
    expect(removeComment(ws, added.value.id, 'Remove').ok).toBe(true);
    expect(recordComments(ws, 'project', 'P001')).toEqual([]);
    expect(ws.store.exportHistory().undo.length).toBe(before + 2);
    ws.store.undo();
    expect(recordComments(ws, 'project', 'P001').map((comment) => comment.text)).toEqual(['Version relue']);
    expect(removeComment(ws, 'missing', 'Remove')).toMatchObject({ ok: false, refusal: { code: 'COMMENT_UNKNOWN' } });
    await ws.persistence?.stop();
  });

  it('the history of a record lists what each gesture changed on it, the most recent first, with its comments', async () => {
    const { ws } = await open();
    createRecord(ws.store, 'project', { name: 'Site web', code: 'WEB' });
    const task = createRecord(ws.store, 'workItem', { project: 'P001', title: 'Maquette' }, { label: 'New task' });
    const other = createRecord(ws.store, 'workItem', { project: 'P001', title: 'Autre' }, { label: 'New task' });
    if (!task.ok || !other.ok) throw new Error('task refused');
    updateRecord(ws.store, 'workItem', task.value.id, { status: 'IN_PROGRESS', due: '2027-01-15' }, { gesture: { label: 'Edit task', coalesce: false } });
    addComment(ws, 'workItem', task.value.id, 'Brief reçu', 'Comment on task');
    updateRecord(ws.store, 'workItem', other.value.id, { title: 'Autre chose' }, { gesture: { label: 'Edit other', coalesce: false } });
    const events = recordHistory(ws, 'workItem', task.value.id);
    expect(events.map((event) => [event.op, event.label])).toEqual([['comment', 'Comment on task'], ['update', 'Edit task'], ['insert', 'New task']]);
    const edit = events[1]!;
    expect(edit.fields.map((change) => [change.key, change.before, change.after])).toEqual(expect.arrayContaining([['status', 'TODO', 'IN_PROGRESS'], ['due', undefined, '2027-01-15']]));
    expect(edit.fields.find((change) => change.key === 'status')?.label).toBe(ws.store.entityDef('workItem')!.fields.find((field) => field.key === 'status')!.label);
    expect(edit.by).toBe('alex');
    // An undone gesture stays in the list, marked undone.
    ws.store.undo();
    ws.store.undo();
    expect(recordHistory(ws, 'workItem', task.value.id).map((event) => [event.op, event.undone])).toEqual([['comment', true], ['update', false], ['insert', false]]);
    await ws.persistence?.stop();
  });

  it('works the same on the Tracker pack: nothing is declared by a pack', async () => {
    const { ws } = await open(TRACKER_PACK);
    const stage = ws.store.table('role').all()[0]!;
    expect(addComment(ws, 'role', stage.id, 'To review with sourcing', 'Comment').ok).toBe(true);
    expect(recordComments(ws, 'role', stage.id).map((comment) => comment.text)).toEqual(['To review with sourcing']);
    expect(TRACKER_PACK.entities.some((entity) => entity.key === COMMENT_ENTITY)).toBe(false);
    await ws.persistence?.stop();
  });
});
