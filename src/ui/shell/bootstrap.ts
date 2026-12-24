// Opening the workspace in the browser: from IndexedDB when there is one,
// created from the pack otherwise; saved after each transaction. Export and
// import of the whole workspace as a ".jalons.json" file (architecture § 6).
import { openWorkspace, type Workspace } from '../../core/config';
import type { ConfigPack } from '../../core/model/pack';
import type { ChangeSet, Result, Snapshot } from '../../core/model/records';
import type { StorageAdapter } from '../../core/model/services';
import {
  buildSnapshot, IndexedDbAdapter, MemoryAdapter, parseSnapshot, serializeSnapshot, snapshotFileName, type SaveState,
} from '../../core/storage';

const USER_KEY = 'jalons.user';
const THEME_KEY = 'jalons.theme';
export const WORKSPACE_ID = 'default';

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing, storage refused: the value lives for the session only.
  }
}

/** The name written in the audit stamps: asked once, kept on this computer. */
export const identity = {
  name: (): string => stored(USER_KEY)?.trim() || 'Moi',
  set: (name: string): void => store(USER_KEY, name.trim()),
};

/** The theme is kept outside the workspace so that the first paint already has it. */
export const themeMemory = {
  get: (): 'light' | 'dark' => (stored(THEME_KEY) === 'dark' ? 'dark' : 'light'),
  set: (theme: 'light' | 'dark'): void => store(THEME_KEY, theme),
};

/** Where the workspace is kept on this computer. */
export interface WorkspaceStorage {
  adapter: StorageAdapter;
  /** False when the browser offers no IndexedDB: the work lives in memory only. */
  durable: boolean;
}

export interface Booted extends WorkspaceStorage {
  ws: Workspace;
}

export interface BootOptions {
  pack: ConfigPack;
  storage: WorkspaceStorage;
  onSaveState(state: SaveState, error?: unknown): void;
}

/**
 * Opens the storage of this computer and reads what it holds: the snapshot
 * names the pack the workspace was made with, null when nothing is stored yet.
 */
export async function openStorage(): Promise<{ storage: WorkspaceStorage; stored: Snapshot | null }> {
  if (typeof indexedDB !== 'undefined') {
    const adapter = new IndexedDbAdapter({ workspaceId: WORKSPACE_ID });
    try {
      // A first read tells whether the browser really lets this page store.
      return { storage: { adapter, durable: true }, stored: await adapter.load() };
    } catch (error) {
      if (!isStorageFailure(error)) throw error;
    }
  }
  return { storage: { adapter: new MemoryAdapter(), durable: false }, stored: null };
}

export async function bootWorkspace(options: BootOptions): Promise<Booted> {
  const ws = await openWorkspace({
    pack: options.pack, adapter: options.storage.adapter, user: identity.name, onSaveState: options.onSaveState,
  });
  return { ws, adapter: options.storage.adapter, durable: options.storage.durable };
}

/** Empties the storage: the next opening starts a workspace from nothing. */
export async function emptyStorage(storage: WorkspaceStorage): Promise<WorkspaceStorage> {
  if (storage.adapter instanceof IndexedDbAdapter) {
    await storage.adapter.remove();
    return { adapter: storage.adapter, durable: storage.durable };
  }
  return { adapter: new MemoryAdapter(), durable: false };
}

function isStorageFailure(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name ?? '';
  return ['SecurityError', 'InvalidStateError', 'UnknownError', 'NotFoundError', 'QuotaExceededError'].includes(name)
    || /indexeddb/i.test(String((error as Error | null)?.message ?? ''));
}

/** The whole workspace as the text of a ".jalons.json" file, and the name of that file. */
export function exportWorkspace(ws: Workspace, name: string): { fileName: string; text: string } {
  return { fileName: snapshotFileName(name), text: serializeSnapshot(buildSnapshot(ws.store, ws.clock)) };
}

/** Hands a text to the browser as a downloaded file. */
export function downloadText(fileName: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lets the user pick one file; resolves with its text, or null when nothing is picked. */
export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) resolve(null);
      else file.text().then((text) => resolve({ name: file.name, text }), () => resolve(null));
    });
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    document.body.appendChild(input);
    input.click();
  });
}

/** Reads the text of an exported workspace. */
export function readWorkspaceFile(text: string): Result<Snapshot> {
  return parseSnapshot(text);
}

/** Writes a whole workspace into the storage; whoever calls reopens afterwards. */
export async function writeSnapshot(storage: WorkspaceStorage, snapshot: Snapshot): Promise<void> {
  const change: ChangeSet = { kind: 'load', gesture: { label: 'Import', undoable: false }, changes: [], entities: Object.keys(snapshot.tables) };
  await storage.adapter.save(snapshot, change);
}

/**
 * Replaces the stored workspace by an imported one. The running workspace is
 * stopped first (its last changes saved), then the caller reopens.
 */
export async function replaceWorkspace(booted: Booted, snapshot: Snapshot): Promise<void> {
  await booted.ws.persistence?.stop();
  await writeSnapshot(booted, snapshot);
}

/** Stops the running workspace and empties its storage: the application starts over. */
export async function forgetWorkspace(booted: Booted): Promise<WorkspaceStorage> {
  await booted.ws.persistence?.stop();
  return emptyStorage(booted);
}
