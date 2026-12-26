// A line a screen adds to a menu beside the commands of the registry: enabled, or greyed WITH the reason
// (architecture § 5.2: a greyed entry says what to do first). One builder, so that no screen greys without saying why.
import type { MenuItem } from './registry';

/** `state` is true, or the sentence shown on the greyed line. */
export function menuLine(id: string, label: string, state: true | string): MenuItem {
  return state === true ? { kind: 'command', id, label, enabled: true } : { kind: 'command', id, label, enabled: false, reason: state };
}

/** The first reason that holds, else true: `firstReason([!row, 'Select a row first.'], [locked, 'Read-only: …'])`. */
export function firstReason(...checks: readonly (readonly [boolean, string])[]): true | string {
  for (const [holds, reason] of checks) if (holds) return reason;
  return true;
}
