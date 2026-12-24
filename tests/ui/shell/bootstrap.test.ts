// Starting, leaving and reopening a workspace on the storage of the computer:
// each workspace opens with the pack it was made with, and a workspace left
// leaves nothing behind in the next one.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { IndexedDbAdapter } from '../../../src/core/storage';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import {
  bootWorkspace, emptyStorage, exportWorkspace, forgetWorkspace, openStorage, readWorkspaceFile, replaceWorkspace, writeSnapshot,
  WORKSPACE_ID,
} from '../../../src/ui/shell/bootstrap';
import { resolveOpening, type PackOption } from '../../../src/ui/shell/pack-choice';

const words = { fr: '', en: '' };
const OPTIONS: PackOption[] = [{ pack: GENERIC_PACK, title: words, text: words }, { pack: trackerPack, title: words, text: words }];
const onSaveState = (): void => {};

beforeEach(async () => {
  await new IndexedDbAdapter({ workspaceId: WORKSPACE_ID }).remove();
});

describe('storage of the workspace', () => {
  it('is empty at the first run: the user is asked what to start from', async () => {
    const { storage, stored } = await openStorage();
    expect(stored).toBeNull();
    expect(storage.durable).toBe(true);
    expect(resolveOpening(OPTIONS, stored)).toEqual({ kind: 'choose' });
  });

  it('keeps a Tracker workspace with its seeded reference lists, reopened with the Tracker pack', async () => {
    const first = await openStorage();
    const booted = await bootWorkspace({ pack: trackerPack, storage: first.storage, onSaveState });
    expect(booted.ws.created).toBe(true);
    expect(booted.ws.store.table('activityType').count()).toBe(76);
    await booted.ws.persistence?.stop();

    const again = await openStorage();
    expect(resolveOpening(OPTIONS, again.stored)).toEqual({ kind: 'open', pack: trackerPack });
    const reopened = await bootWorkspace({ pack: trackerPack, storage: again.storage, onSaveState });
    expect(reopened.ws.created).toBe(false);
    expect(reopened.ws.store.readOnly().on).toBe(false);
    expect(reopened.ws.store.table('activityType').count()).toBe(76);
    expect(reopened.ws.store.table('role').count()).toBe(23);
    expect(reopened.ws.store.table('stage').count()).toBe(5);
    await reopened.ws.persistence?.stop();
  });

  it('starts over: the workspace left is erased and the next one runs with its own pack', async () => {
    const generic = await bootWorkspace({ pack: GENERIC_PACK, storage: (await openStorage()).storage, onSaveState });
    expect(generic.ws.config.pack().id).toBe('generic');

    const storage = await forgetWorkspace(generic);
    expect((await openStorage()).stored).toBeNull();
    // What is handed to the next opening is the storage alone, not the workspace left.
    expect(Object.keys(storage).sort()).toEqual(['adapter', 'durable']);

    const tracker = await bootWorkspace({ pack: trackerPack, storage, onSaveState });
    expect(tracker.ws).not.toBe(generic.ws);
    expect(tracker.ws.config.pack().id).toBe('tracker');
    expect(tracker.ws.i18n.locale).toBe('en');
    expect(tracker.ws.store.entityDef('activityType')).toBeDefined();
    expect((await openStorage()).stored?.pack).toEqual({ id: 'tracker', version: trackerPack.version });
    await tracker.ws.persistence?.stop();
  });

  it('opens with its own workspace even when handed a running one as the storage', async () => {
    const generic = await bootWorkspace({ pack: GENERIC_PACK, storage: (await openStorage()).storage, onSaveState });
    await generic.ws.persistence?.stop();
    const again = await bootWorkspace({ pack: GENERIC_PACK, storage: generic, onSaveState });
    expect(again.ws).not.toBe(generic.ws);
    expect(Object.keys(again).sort()).toEqual(['adapter', 'durable', 'ws']);
    await again.ws.persistence?.stop();
  });

  it('imports an exported file into an empty storage, and over a running workspace', async () => {
    const tracker = await bootWorkspace({ pack: trackerPack, storage: (await openStorage()).storage, onSaveState });
    const file = exportWorkspace(tracker.ws, 'Tracker');
    expect(file.fileName.endsWith('.jalons.json')).toBe(true);
    const read = readWorkspaceFile(file.text);
    if (!read.ok) throw new Error(read.refusal.message);

    const empty = await forgetWorkspace(tracker);
    await writeSnapshot(empty, read.value);
    expect(resolveOpening(OPTIONS, (await openStorage()).stored)).toEqual({ kind: 'open', pack: trackerPack });

    const generic = await bootWorkspace({ pack: GENERIC_PACK, storage: await emptyStorage(empty), onSaveState });
    await replaceWorkspace(generic, read.value);
    const opening = resolveOpening(OPTIONS, (await openStorage()).stored);
    expect(opening).toEqual({ kind: 'open', pack: trackerPack });
    const reopened = await bootWorkspace({ pack: trackerPack, storage: generic, onSaveState });
    expect(reopened.ws.store.readOnly().on).toBe(false);
    expect(reopened.ws.store.table('activityType').count()).toBe(76);
    await reopened.ws.persistence?.stop();
  });
});
