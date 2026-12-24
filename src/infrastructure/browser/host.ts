// The host port in a browser: the build embedded by tools/build.mjs, the
// storage estimate of the browser, its high-resolution timer and its printing.
import type { HostGateway, StorageUsage } from '../../application/ports/host';

declare const __JALONS_VERSION__: string | undefined;
declare const __JALONS_BUILD__: string | undefined;

/** The room the keys of the local storage take, when the browser gives no estimate (a page opened from file://). */
function localStorageBytes(): number {
  try {
    let total = 0;
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index) ?? '';
      // Strings are stored as UTF-16: two bytes a character.
      total += (key.length + (window.localStorage.getItem(key)?.length ?? 0)) * 2;
    }
    return total;
  } catch {
    return 0;
  }
}

/** The name of the lock: the storage is one per origin, so is the writer. */
const WRITER_LOCK = 'jalons.writer';
/** Held once by this page: opening another workspace in the same page claims nothing again. */
let writerHeld = false;

interface LockManagerLike {
  request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown) => unknown): Promise<unknown>;
}

function claimWriter(): Promise<boolean> {
  if (writerHeld) return Promise.resolve(true);
  const locks = (navigator as unknown as { locks?: LockManagerLike }).locks;
  // A browser without locks cannot tell: the page writes, as before.
  if (!locks || typeof locks.request !== 'function') return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    locks.request(WRITER_LOCK, { ifAvailable: true }, (lock) => {
      if (lock === null || lock === undefined) {
        resolve(false);
        return undefined;
      }
      writerHeld = true;
      resolve(true);
      // Never settled: the lock is held until the page goes.
      return new Promise<void>(() => undefined);
    }).catch(() => resolve(true));
  });
}

export const browserHost: HostGateway = {
  build: {
    version: typeof __JALONS_VERSION__ === 'string' ? __JALONS_VERSION__ : '0.0.0',
    date: typeof __JALONS_BUILD__ === 'string' ? __JALONS_BUILD__ : '',
  },
  async usage(): Promise<StorageUsage | null> {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate && typeof estimate.usage === 'number' && (estimate.quota ?? 0) > 0) return { used: estimate.usage, quota: estimate.quota ?? 0 };
    } catch {
      // No estimate from this browser: what the local storage holds is counted instead.
    }
    const used = localStorageBytes();
    return used > 0 ? { used, quota: 0 } : null;
  },
  now: () => performance.now(),
  print: () => window.print(),
  sizeOf: (text) => new Blob([text]).size,
  claimWriter,
};
