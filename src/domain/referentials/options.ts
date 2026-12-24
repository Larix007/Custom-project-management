// What a pack declares for its referential screens (feature "referentials"):
// the groups of the navigation and the entities that accept a pasted list.
// Data only.
import type { PasteProfile } from './paste';

/** One group of the navigation of the referential screens. */
export interface ReferentialGroup {
  id: string;
  label: string;
  /** Entity keys, in the order shown. */
  entities: readonly string[];
}

export interface ReferentialOptions {
  /** Groups of the navigation; entities of class "reference" that no group names come last, under "Other". */
  groups?: readonly ReferentialGroup[];
  /** Entities left out of the screens (edited by a screen of their own). */
  hidden?: readonly string[];
  /** Entities that accept "Paste a list…" (R-CFG-09). */
  paste?: readonly PasteProfile[];
  /** Entities whose records may be merged into another one ("replace everywhere"); all references when absent. */
  merge?: readonly string[];
  /** Entities whose delivered rows may be put back in place of the list ("Restore the delivered list…", F-CFG-16). */
  restore?: readonly string[];
}

export const REFERENTIALS_FEATURE = 'referentials';
