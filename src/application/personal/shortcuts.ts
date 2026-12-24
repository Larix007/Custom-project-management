// The keyboard shortcuts of the user (architecture § 8 bis D), built on the
// shortcut map of the command registry: every command can be given another
// key, or none; a key two commands of the same screen would share is refused
// unless the user takes it from the other one. Each user has his own.
import type { CommandOverride } from '../../domain/model/pack';
import { ok, refused, type Result } from '../../domain/model/records';
import { normalizeShortcut, type CommandRegistry, type Ctx } from '../commands';
import type { Preferences } from './preferences';

export interface ShortcutRow {
  id: string;
  label: string;
  group: string;
  /** The shortcut the application and the pack deliver ("" for none). */
  delivered: string;
  /** The shortcut that runs the command now ("" for none). */
  current: string;
  changed: boolean;
  /** Labels of the other commands of the same screens that answer to the same key. */
  conflicts: string[];
}

export interface ShortcutEditor {
  /** Applies the shortcuts of the pack then those of the user to the registry: at start, and after each change. */
  apply(): void;
  rows(ctx: Ctx): ShortcutRow[];
  /** The ids of the commands a shortcut given to this command would clash with. */
  clashes(commandId: string, shortcut: string): string[];
  /**
   * Gives a command another shortcut (null or "" for none). A key another command of the same
   * screens already answers to is refused, unless `take`: the other command then loses it.
   */
  set(commandId: string, shortcut: string | null, options?: { take?: boolean }): Result<void>;
  reset(commandId: string): Result<void>;
  resetAll(): Result<void>;
}

/** True for a key that can be a shortcut: with Ctrl or Alt, or a function key. A plain letter would fire while typing. */
export function isUsableShortcut(shortcut: string): boolean {
  const normal = normalizeShortcut(shortcut);
  if (!normal) return false;
  const parts = normal.split('+');
  const key = parts[parts.length - 1]!;
  return parts.includes('Ctrl') || parts.includes('Alt') || /^F\d{1,2}$/.test(key);
}

export function createShortcutEditor(
  registry: CommandRegistry, prefs: Preferences, packOverrides: () => readonly CommandOverride[],
): ShortcutEditor {
  const userOverrides = (map: Record<string, string | null>): CommandOverride[] =>
    Object.entries(map).map(([id, shortcut]) => ({ id, shortcut: shortcut === null ? null : shortcut }));
  const applyMap = (map: Record<string, string | null>): void => {
    const byId = new Map<string, CommandOverride>();
    for (const change of packOverrides()) byId.set(change.id, change);
    for (const change of userOverrides(map)) byId.set(change.id, { ...byId.get(change.id), ...change });
    registry.applyOverrides(Array.from(byId.values()));
  };
  /** The shortcuts without what the user changed. */
  const deliveredMap = (): Map<string, string> => {
    applyMap({});
    const delivered = new Map(registry.list({ includeHidden: true }).map((command) => [command.id, normalizeShortcut(command.shortcut ?? '')]));
    applyMap(prefs.shortcuts());
    return delivered;
  };
  const shareScreen = (a: string, b: string): boolean => {
    const first = registry.get(a)?.views;
    const second = registry.get(b)?.views;
    return !first || !second || first.length === 0 || second.length === 0 || first.some((view) => second.includes(view));
  };

  const editor: ShortcutEditor = {
    apply: () => applyMap(prefs.shortcuts()),

    rows(ctx) {
      const delivered = deliveredMap();
      const conflicts = new Map<string, string[]>();
      for (const clash of registry.shortcutConflicts()) {
        for (const id of clash.ids) conflicts.set(id, clash.ids.filter((other) => other !== id));
      }
      return registry.list({ includeHidden: true }).map((command) => {
        const current = normalizeShortcut(command.shortcut ?? '');
        return {
          id: command.id, label: registry.label(command.id, ctx), group: command.group ?? '',
          delivered: delivered.get(command.id) ?? '', current, changed: current !== (delivered.get(command.id) ?? ''),
          conflicts: (conflicts.get(command.id) ?? []).map((id) => registry.label(id, ctx)),
        };
      });
    },

    clashes(commandId, shortcut) {
      const normal = normalizeShortcut(shortcut);
      if (!normal) return [];
      return (registry.shortcuts().get(normal) ?? []).filter((id) => id !== commandId && shareScreen(commandId, id));
    },

    set(commandId, shortcut, options = {}) {
      if (!registry.get(commandId)) return refused({ code: 'COMMAND_UNKNOWN', message: `Unknown command '${commandId}'.`, params: { id: commandId } });
      const normal = shortcut === null ? '' : normalizeShortcut(shortcut);
      if (shortcut !== null && shortcut.trim().length > 0 && !isUsableShortcut(shortcut)) {
        return refused({ code: 'SHORTCUT_PLAIN', message: 'A shortcut needs Ctrl or Alt, or is a function key.' });
      }
      const delivered = deliveredMap();
      const map = prefs.shortcuts();
      const put = (id: string, value: string): void => {
        if (value === (delivered.get(id) ?? '')) delete map[id];
        else map[id] = value.length > 0 ? value : null;
      };
      const clashes = editor.clashes(commandId, normal);
      if (clashes.length > 0 && !options.take) {
        const other = registry.get(clashes[0]!)!;
        const label = typeof other.label === 'string' ? other.label : clashes[0]!;
        return refused({
          code: 'SHORTCUT_TAKEN', params: { shortcut: normal, command: label, ids: clashes },
          message: `${normal} already runs '${label}'.`,
        });
      }
      for (const id of clashes) put(id, '');
      put(commandId, normal);
      const stored = prefs.setShortcuts(map);
      if (stored.ok) editor.apply();
      return stored;
    },

    reset(commandId) {
      const map = prefs.shortcuts();
      if (!(commandId in map)) return ok(undefined);
      delete map[commandId];
      const stored = prefs.setShortcuts(map);
      if (stored.ok) editor.apply();
      return stored;
    },

    resetAll() {
      const stored = prefs.setShortcuts({});
      if (stored.ok) editor.apply();
      return stored;
    },
  };
  return editor;
}
