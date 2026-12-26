// The memory of the device in a browser: localStorage, when the page may use it.
import type { DeviceMemory } from '../../application/ports/system';

export const browserMemory: DeviceMemory = {
  get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Private browsing, storage refused: the value lives for the session only.
    }
  },
  keys() {
    try {
      return Array.from({ length: window.localStorage.length }, (_, index) => window.localStorage.key(index) ?? '').filter((key) => key !== '');
    } catch {
      return [];
    }
  },
};
