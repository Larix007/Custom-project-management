// Starting, leaving and reopening a workspace on the storage of the computer:
// each workspace opens with the pack it was made with, and a workspace left
// leaves nothing behind in the next one.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bootWorkspace as boot, deviceIdentity, emptyStorage, exportWorkspace, forgetWorkspace, readWorkspaceFile, replaceWorkspace,
  themeMemory, writeSnapshot, type BootOptions,
} from '../../../src/application/workspace/session';
import { IndexedDbAdapter, MemoryAdapter } from '../../../src/infrastructure/storage/adapters';
import { localWorkspaceStorage, WORKSPACE_ID } from '../../../src/infrastructure/storage/local-storage';
import { GENERIC_PACK } from '../../../src/packs/generic';
import { trackerPack } from '../../../src/packs/tracker';
import { resolveOpening, type PackOption } from '../../../src/ui/shell/pack-choice';
import { memoryOfTest, testEnvironment } from '../../support/workspace';

const words = { fr: '', en: '' };
const OPTIONS: PackOption[] = [{ pack: GENERIC_PACK, title: words, text: words }, { pack: trackerPack, title: words, text: words }];
const onSaveState = (): void => {};
// The application as src/main.tsx assembles it, files and device memory kept in memory.
const env = testEnvironment();
const openStorage = () => env.storage.open();
const bootWorkspace = (options: BootOptions) => boot(env, options);

beforeEach(async () => {
  await new IndexedDbAdapter({ workspaceId: WORKSPACE_ID }).clear();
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
    // Adapted: a booted workspace now carries the profiles of its users too, attached to its own store.
    expect(Object.keys(again).sort()).toEqual(['adapter', 'durable', 'profiles', 'ws']);
    expect(again.profiles).not.toBe(generic.profiles);
    expect(again.profiles.current().name).toBe(generic.profiles.current().name);
    await again.ws.persistence?.stop();
  });

  it('imports an exported file into an empty storage, and over a running workspace', async () => {
    const tracker = await bootWorkspace({ pack: trackerPack, storage: (await openStorage()).storage, onSaveState });
    const file = exportWorkspace(env, tracker.ws, 'Tracker');
    expect(file.fileName.endsWith('.jalons.json')).toBe(true);
    const read = readWorkspaceFile(env, file.text);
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

describe('what the device remembers', () => {
  it('names the user "Moi" until a name is given, then keeps the name without its edge spaces', () => {
    const identity = deviceIdentity(memoryOfTest());
    expect(identity.name()).toBe('Moi');
    identity.set('  Alex Martin ');
    expect(identity.name()).toBe('Alex Martin');
    identity.set('   ');
    expect(identity.name()).toBe('Moi');
  });

  it('writes the name of the device in the audit stamps of the workspace it boots', async () => {
    const named = testEnvironment({ memory: memoryOfTest({ 'jalons.user': 'Alex' }) });
    const booted = await boot(named, { pack: GENERIC_PACK, storage: (await named.storage.open()).storage, onSaveState });
    expect(booted.ws.user()).toBe('Alex');
    await booted.ws.persistence?.stop();
  });

  it('keeps the theme: light unless dark was chosen', () => {
    const memory = memoryOfTest();
    expect(themeMemory(memory).get()).toBe('light');
    themeMemory(memory).set('dark');
    expect(themeMemory(memory).get()).toBe('dark');
    expect(themeMemory(memoryOfTest({ 'jalons.theme': 'sepia' })).get()).toBe('light');
  });
});

describe('emptying a storage', () => {
  it('goes through the port: a storage in memory is emptied like the one of the browser', async () => {
    const adapter = new MemoryAdapter();
    const booted = await boot(env, { pack: GENERIC_PACK, storage: { adapter, durable: false }, onSaveState });
    await booted.ws.persistence?.stop();
    expect(await adapter.load()).not.toBeNull();
    const emptied = await emptyStorage(booted);
    expect(emptied).toEqual({ adapter, durable: false });
    expect(await adapter.load()).toBeNull();
  });

  it('falls back to memory when the device offers no IndexedDB, and says the work will not last', async () => {
    const { storage, stored } = await localWorkspaceStorage({ factory: { open: () => { throw Object.assign(new Error('denied'), { name: 'SecurityError' }); } } as unknown as IDBFactory }).open();
    expect(stored).toBeNull();
    expect(storage.durable).toBe(false);
    expect(storage.adapter).toBeInstanceOf(MemoryAdapter);
  });
});
