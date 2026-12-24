// Access to the application from the components, and the two subscriptions
// every screen needs: the interface state and "the data changed".
import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { App } from './app-model';
import type { UiSnapshot } from './ui-state';

export const AppContext = createContext<App | null>(null);

export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error('No application in context.');
  return app;
}

/** A part of the interface state; the component is drawn again when it changes. */
export function useUi<T>(select: (state: UiSnapshot) => T): T {
  const app = useApp();
  const [value, setValue] = useState(() => select(app.ui.get()));
  useEffect(() => {
    const read = (): void => setValue(() => select(app.ui.get()));
    read();
    return app.ui.subscribe(read);
  }, [app]);
  return value;
}

/**
 * A number that changes each time the data or the configuration changes:
 * every view is derived from the store and follows it without a "Refresh".
 */
export function useDataVersion(): number {
  const app = useApp();
  const [version, setVersion] = useState(0);
  const drawnAt = app.refreshes();
  useEffect(() => {
    const bump = (): void => setVersion((current) => current + 1);
    const offStore = app.ws.store.subscribe(bump);
    const offConfig = app.ws.config.subscribe(bump);
    const offRefresh = app.onRefresh(bump);
    // The workspace was locked or unlocked between the drawing and now (another window writes it, R-APP-07): draw again.
    if (app.refreshes() !== drawnAt) bump();
    return () => {
      offStore();
      offConfig();
      offRefresh();
    };
  }, [app]);
  return version;
}
