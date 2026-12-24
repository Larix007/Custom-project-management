// What the tests of the application run on: the in-memory store engine, the
// clock and the ids of the machine, a codec, files and a device memory that
// live in memory. The application itself receives them from src/main.tsx.
import { testDocuments } from './documents';
import type { Environment } from '../../src/application/ports/environment';
import type { PickedFile } from '../../src/application/ports/files';
import type { DeviceMemory } from '../../src/application/ports/system';
import { openWorkspace as open, type OpenOptions, type Workspace } from '../../src/application/workspace/open';
import { localWorkspaceStorage } from '../../src/infrastructure/storage/local-storage';
import { MemoryRestorePoints } from '../../src/infrastructure/storage/restore-points';
import { snapshotCodec } from '../../src/infrastructure/storage/snapshot-codec';
import { createStore } from '../../src/infrastructure/store/store';
import { systemClock } from '../../src/infrastructure/system/clock';
import { systemUuid } from '../../src/infrastructure/system/uuid';
import { xlsxWriter } from '../../src/infrastructure/xlsx/writer';

type Wired = 'createStore' | 'clock' | 'newId';
export type TestOpenOptions = Omit<OpenOptions, Wired> & Partial<Pick<OpenOptions, Wired>>;

/** `openWorkspace` on the in-memory engine; a test still injects its own clock or ids when it needs to. */
export function openWorkspace(options: TestOpenOptions): Promise<Workspace> {
  return open({
    ...options,
    createStore: options.createStore ?? createStore,
    clock: options.clock ?? systemClock,
    newId: options.newId ?? systemUuid,
  });
}

/** A device memory that lives as long as the test. */
export function memoryOfTest(initial: Record<string, string> = {}): DeviceMemory {
  const kept = new Map(Object.entries(initial));
  return { get: (key) => kept.get(key) ?? null, set: (key, value) => void kept.set(key, value) };
}

export interface TestEnvironment extends Environment {
  /** The files handed to the user, in order. */
  saved: { fileName: string; text: string; bytes?: Uint8Array }[];
  /** The file the next pick answers with (null: the user picks nothing). */
  picked: PickedFile | null;
}

/** The environment of the application with the real engine and storage gateway, and files kept in memory. */
export function testEnvironment(overrides: Partial<Environment> = {}): TestEnvironment {
  const env: TestEnvironment = {
    clock: systemClock,
    newId: systemUuid,
    createStore,
    storage: localWorkspaceStorage(),
    restorePoints: new MemoryRestorePoints(),
    snapshots: snapshotCodec,
    memory: memoryOfTest(),
    sheets: xlsxWriter,
    documents: testDocuments(),
    saved: [],
    picked: null,
    files: {
      saveText: (fileName, text) => void env.saved.push({ fileName, text }),
      saveBytes: (fileName, bytes) => void env.saved.push({ fileName, text: '', bytes }),
      pickText: async () => env.picked,
    },
    ...overrides,
  };
  return env;
}
