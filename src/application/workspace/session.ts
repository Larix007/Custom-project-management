// The life of the workspace of this device: opened from its storage with the
// pack it was made with, exported and imported as a file, left for another
// one. Use cases over the ports: no adapter is named here (architecture § 6).
import type { ConfigPack } from '../../domain/model/pack';
import type { Derivation } from '../../domain/model/rules';
import type { ChangeSet, Result, Snapshot } from '../../domain/model/records';
import { snapshotFileName } from '../../domain/workspace/format';
import type { UpdateHandler } from '../config/updates';
import type { Environment } from '../ports/environment';
import type { WorkspaceStorage } from '../ports/storage';
import type { DeviceMemory, Identity } from '../ports/system';
import { profileSession, type ProfileService } from '../personal/profiles';
import { openWorkspace, type Workspace } from './open';
import type { SaveState } from './persist';
import { buildSnapshot } from './snapshot';

const USER_KEY = 'jalons.user';
const THEME_KEY = 'jalons.theme';
/** The name written in the audit stamps until the user gives one. */
const DEFAULT_USER_NAME = 'Moi';

export type Theme = 'light' | 'dark';

/** The name written in the audit stamps: asked once, kept on this device. */
export function deviceIdentity(memory: DeviceMemory): Identity {
  return {
    name: () => memory.get(USER_KEY)?.trim() || DEFAULT_USER_NAME,
    set: (name) => memory.set(USER_KEY, name.trim()),
  };
}

/** The theme is kept outside the workspace so that the first paint already has it. */
export function themeMemory(memory: DeviceMemory): { get(): Theme; set(theme: Theme): void } {
  return {
    get: () => (memory.get(THEME_KEY) === 'dark' ? 'dark' : 'light'),
    set: (theme) => memory.set(THEME_KEY, theme),
  };
}

/** A running workspace and where it is kept. */
export interface Booted extends WorkspaceStorage {
  ws: Workspace;
  /** The profiles of the users of the workspace, and the one this device uses. */
  profiles: ProfileService;
}

export interface BootOptions {
  pack: ConfigPack;
  storage: WorkspaceStorage;
  onSaveState(state: SaveState, error?: unknown): void;
  /** The calculations of derived fields the features plugged in, by name. */
  derivations?: Iterable<readonly [string, Derivation]>;
  /** The procedures the pack updates may call, by name. */
  handlers?: Record<string, UpdateHandler>;
}

/** Opens the workspace the storage holds, or creates it from the pack; saved after each transaction. */
export async function bootWorkspace(env: Environment, options: BootOptions): Promise<Booted> {
  // The audit stamps bear the name of the profile in use; what is personal is stored under its id.
  const session = profileSession(env.memory);
  const ws = await openWorkspace({
    pack: options.pack, adapter: options.storage.adapter, createStore: env.createStore, clock: env.clock, newId: env.newId,
    user: session.user, userKey: session.userKey, onSaveState: options.onSaveState,
    derivations: options.derivations, handlers: options.handlers,
  });
  const profiles = session.attach(ws.store, (key, fallback, params) => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback));
  // A device that has no profile in this workspace yet gets one, under the name it gave at first run.
  profiles.ensure();
  return { ws, profiles, adapter: options.storage.adapter, durable: options.storage.durable };
}

/** Empties the storage: the next opening starts a workspace from nothing. */
export async function emptyStorage(storage: WorkspaceStorage): Promise<WorkspaceStorage> {
  await storage.adapter.clear();
  return { adapter: storage.adapter, durable: storage.durable };
}

/** The whole workspace as the text of a ".jalons.json" file, and the name of that file. */
export function exportWorkspace(env: Pick<Environment, 'snapshots'>, ws: Workspace, name: string): { fileName: string; text: string } {
  return { fileName: snapshotFileName(name), text: env.snapshots.serialize(buildSnapshot(ws.store, ws.clock)) };
}

/** Reads the text of an exported workspace. */
export function readWorkspaceFile(env: Pick<Environment, 'snapshots'>, text: string): Result<Snapshot> {
  return env.snapshots.parse(text);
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
