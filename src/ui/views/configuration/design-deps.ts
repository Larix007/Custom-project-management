// What the use cases of the configuration receive from the interface: the
// store, the configuration, the lists, and the names of the gestures in the
// language of the workspace.
import type { DesignDeps } from '../../../application/config';
import type { ListService } from '../../../application/ports/services';
import type { App } from '../../shell/app-model';

export function designDeps(app: App): DesignDeps & { lists: ListService } {
  const { ws } = app;
  return { store: ws.store, config: ws.config, lists: ws.lists, name: (key, fallback, params) => (ws.i18n.has(key) ? ws.i18n.t(key, params) : fallback) };
}

/** Says a refusal as a note; true when the gesture was written. */
export function settled(app: App, result: { ok: boolean; refusal?: { code: string; message: string; params?: Record<string, unknown> } }): boolean {
  if (!result.ok && result.refusal) app.notifier.note(app.say(result.refusal), { level: 'warning' });
  return result.ok;
}
