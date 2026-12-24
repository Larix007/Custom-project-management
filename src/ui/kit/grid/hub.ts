// Which grid the commands of the application act upon (Copy, Fill down,
// Find, Export…): the one that last had the focus. One hub per application,
// handed to the grids through the kit context — no global state.
import type { GridApi } from './types';

export interface GridHub {
  /** The grid the user works in, if any is on screen. */
  active(): GridApi | null;
  activate(api: GridApi): void;
  /** A grid that goes away is no longer the active one. */
  release(api: GridApi): void;
}

export function createGridHub(): GridHub {
  let current: GridApi | null = null;
  return {
    active: () => current,
    activate(api) {
      current = api;
    },
    release(api) {
      if (current === api) current = null;
    },
  };
}
