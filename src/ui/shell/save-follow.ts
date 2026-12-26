// What the shell says about the saving of the workspace (architecture § 6,
// § 10.4): the state shown in the top bar with the reason of a failure, one
// note when a save fails (with a way to try again now) and one when the
// storage comes back, and whether leaving the page would lose work. The
// saving itself, and its retries, are the use case (application/workspace/persist).
import type { SaveState } from '../../application/workspace/persist';

export interface SaveFollowHost {
  /** The state for the top bar; `problem` is the reason of the failure, in the words of the storage. */
  show(state: SaveState, problem: string | undefined): void;
  note(text: string, options: { level: 'warning' | 'info'; action?: { label: string; run(): void }; group: string }): void;
  t(key: string, params?: Record<string, string | number>): string;
  /** Saves now what is pending. */
  retry(): void;
}

/** The words of what a storage threw. */
export function problemText(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  return error === undefined || error === null ? '' : String(error);
}

/** Follows the states of the persistence: tells the failure once, not at each retry, and the recovery once. */
export function saveFollower(host: SaveFollowHost): (state: SaveState, error?: unknown) => void {
  let failing = false;
  return (state, error) => {
    const problem = state === 'error' ? problemText(error) : undefined;
    host.show(state, problem);
    if (state === 'error' && !failing) {
      failing = true;
      host.note(host.t(problem ? 'save.failed' : 'save.failedPlain', { problem: problem ?? '' }), { level: 'warning', group: SAVE_GROUP, action: { label: host.t('save.retry'), run: host.retry } });
    } else if (state === 'saved' && failing) {
      failing = false;
      host.note(host.t('save.recovered'), { level: 'info', group: SAVE_GROUP });
    }
  };
}

const SAVE_GROUP = 'save-state';

/** Leaving the page now would lose work: something is not stored yet, or its save failed. */
export const leavingLosesWork = (state: SaveState): boolean => state !== 'saved';
