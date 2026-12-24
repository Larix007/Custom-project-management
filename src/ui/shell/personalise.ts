// The preferences of the user in use, applied to the interface (architecture
// § 8 bis D): theme, density, notes, shortcuts, and the language (which draws
// every screen again). Followed after each change, undo and redo included.
import { themeMemory } from '../../application/workspace/session';
import { META, SETTING_ENTITY } from '../../domain/model/kernel';
import { resolveTheme } from '../../domain/personal';
import type { App } from './app-model';
import { applyTheme } from './commands';

/** The key the device keeps the address left under: the page a user comes back to when his home is "where I was". */
export const LAST_ROUTE_KEY = 'jalons.lastRoute';

function prefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Applies the preferences now and after each change of them; returns what stops following. */
export function followPreferences(app: App): () => void {
  const { prefs, shortcuts } = app.personal;
  const language = prefs.language();
  const apply = (): void => {
    const theme = resolveTheme(prefs.theme(), prefersDark());
    applyTheme(theme);
    // Kept on the device too: the first paint of the next visit already has it.
    themeMemory(app.env.memory).set(theme);
    if (app.ui.get().theme !== theme) app.ui.set({ theme });
    document.documentElement.dataset.density = prefs.density();
    app.notifier.configure(prefs.notes());
    shortcuts.apply();
  };
  apply();
  // "As the device": the theme follows the device when it changes, without a reload.
  const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : undefined;
  media?.addEventListener('change', apply);
  const off = app.ws.store.subscribe((change) => {
    if (!change.entities.includes(SETTING_ENTITY) && !change.meta?.includes(META.overrides) && change.kind !== 'load') return;
    apply();
    // The texts of every screen are in the language chosen: the workspace is opened again with it.
    if (prefs.language() !== language) void app.ws.persistence?.flush().then(() => app.reload());
  });
  return () => {
    off();
    media?.removeEventListener('change', apply);
  };
}
