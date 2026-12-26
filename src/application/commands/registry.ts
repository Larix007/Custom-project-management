// The command registry (architecture § 5.3): toolbars, context menus, the
// command palette and the shortcuts all read the same commands. A command
// that writes is disabled in read-only mode, with the reason shown
// (R-APP-13..17).
import type { CommandOverride } from '../../domain/model/pack';
import { ok, refused, type Refusal, type Result } from '../../domain/model/records';
import type { Services } from '../ports/services';
import { normalizeShortcut, shortcutOfKey, type KeyStroke } from './shortcuts';

/** What a command receives: the services and where the user is. */
export interface Ctx {
  services: Services;
  /** Id of the view shown. */
  view?: string;
  /** Id of the project shown. */
  project?: string;
  /** The records selected in the view. */
  selection?: { entity: string; ids: string[] };
  /** Arguments of this very run (a value picked in a menu, a dropped file…). */
  args?: Record<string, unknown>;
}

export interface Command {
  id: string;
  label: string | ((ctx: Ctx) => string);
  /** True when the command changes data: disabled in read-only mode. */
  writes: boolean;
  /** False for a command whose gesture cannot be undone. */
  undoable?: boolean;
  /**
   * Only for a command that destroys a resource kept outside the workspace, the one case where a
   * gesture cannot be undone (architecture § 8 bis A): the sentence that says what will be lost.
   * The command never runs before the user has read it and confirmed.
   */
  irreversible?(ctx: Ctx): string;
  shortcut?: string;
  group?: string;
  /** Views the command belongs to; everywhere when absent (R-APP-14). */
  views?: string[];
  /** Not offered in menus or in the palette (still runs by id and by shortcut). */
  hidden?: boolean;
  /** Its key also answers while a dialog is open (the help: F1 explains the window being filled). No other key does. */
  overDialog?: boolean;
  /**
   * False while the workspace has nothing this command is about (its pack declares no currencies, no guide, one
   * level only): the command is then offered nowhere - menus, palette, shortcut list, keys - rather than greyed
   * with a reason nobody can act on. A command greyed (`enabled`) is one the user can make available.
   */
  available?(): boolean;
  /** `true`, or the reason why the command is greyed out. */
  enabled?(ctx: Ctx): true | string;
  run(ctx: Ctx): void | Promise<void>;
}

/** Asks the user whether a gesture that cannot be undone may run; resolves true for yes. */
export type ConfirmIrreversible = (warning: string, command: Command) => Promise<boolean>;

export interface CommandState {
  enabled: boolean;
  /** Why the command is disabled; shown as its tooltip. */
  reason?: string;
}

/** One line of a toolbar or of a menu, ready to be drawn. */
export type MenuItem =
  | { kind: 'separator' }
  | { kind: 'command'; id: string; label: string; shortcut?: string; group?: string; enabled: boolean; reason?: string };

export interface CommandRegistry {
  /** Registers a command; an id registered twice is a programming error. */
  register(command: Command): () => void;
  registerAll(commands: readonly Command[]): void;
  /** Labels, shortcuts and visibility changed by the pack or by the user. */
  applyOverrides(overrides: readonly CommandOverride[]): void;
  get(id: string): Command | undefined;
  /** The commands offered in a view (hidden ones aside), in registration order. */
  list(filter?: { view?: string; group?: string; includeHidden?: boolean; includeUnavailable?: boolean }): Command[];
  label(id: string, ctx: Ctx): string;
  state(id: string, ctx: Ctx): CommandState;
  /**
   * Runs the command if it is enabled; a refusal (unknown, disabled, business refusal) is returned.
   * An irreversible command first hands its warning to `confirm`, and runs only on a yes.
   */
  run(id: string, ctx: Ctx, confirm?: ConfirmIrreversible): Promise<Result<void>>;
  /** The command a key stroke runs in this context, if any. */
  commandForKey(stroke: KeyStroke, ctx: Ctx): string | undefined;
  /** Shortcut → command ids (several when views share a key). */
  shortcuts(): Map<string, string[]>;
  /** Shortcuts claimed by two commands that can be offered in the same view. */
  shortcutConflicts(): { shortcut: string; ids: string[] }[];
  /** A list of command ids ('-' for a separator) as menu lines; unknown and hidden ids are left out. */
  menu(ids: readonly string[], ctx: Ctx): MenuItem[];
}

/**
 * Said of a command the workspace has no use for, to whoever runs it by its id. The interface says it in its
 * language under `refusal.COMMAND_UNAVAILABLE` (the code of the refusal a run of such a command gets).
 */
export const UNAVAILABLE = 'This workspace has nothing this command applies to.';
export const UNAVAILABLE_CODE = 'COMMAND_UNAVAILABLE';

const isAvailable = (command: Command): boolean => command.available === undefined || command.available();

function inView(command: Command, view: string | undefined): boolean {
  return !command.views || command.views.length === 0 || (view !== undefined && command.views.includes(view));
}

export function createCommandRegistry(): CommandRegistry {
  const commands = new Map<string, Command>();
  const overrides = new Map<string, CommandOverride>();

  const resolved = (id: string): Command | undefined => {
    const command = commands.get(id);
    if (!command) return undefined;
    const change = overrides.get(id);
    if (!change) return command;
    return {
      ...command,
      ...(change.label !== undefined ? { label: change.label } : {}),
      ...(change.group !== undefined ? { group: change.group } : {}),
      ...(change.hidden !== undefined ? { hidden: change.hidden } : {}),
      ...(change.shortcut !== undefined ? { shortcut: change.shortcut ?? undefined } : {}),
    };
  };

  const unknown = (id: string): Refusal => ({ code: 'COMMAND_UNKNOWN', message: `Unknown command '${id}'.`, params: { id } });

  const registry: CommandRegistry = {
    register(command) {
      if (commands.has(command.id)) throw new Error(`Command '${command.id}' is registered twice.`);
      commands.set(command.id, command);
      return () => {
        commands.delete(command.id);
      };
    },

    registerAll(list) {
      for (const command of list) registry.register(command);
    },

    applyOverrides(list) {
      overrides.clear();
      for (const change of list) overrides.set(change.id, change);
    },

    get: resolved,

    list(filter = {}) {
      const result: Command[] = [];
      for (const id of commands.keys()) {
        const command = resolved(id)!;
        if (command.hidden && !filter.includeHidden) continue;
        if (!filter.includeUnavailable && !isAvailable(command)) continue;
        if (filter.view !== undefined && !inView(command, filter.view)) continue;
        if (filter.group !== undefined && command.group !== filter.group) continue;
        result.push(command);
      }
      return result;
    },

    label(id, ctx) {
      const command = resolved(id);
      if (!command) return id;
      return typeof command.label === 'function' ? command.label(ctx) : command.label;
    },

    // enabled = (not writes or not read-only) and the command's own predicate (R-APP-16).
    state(id, ctx) {
      const command = resolved(id);
      if (!command) return { enabled: false, reason: unknown(id).message };
      if (!isAvailable(command)) return { enabled: false, reason: UNAVAILABLE };
      if (command.writes) {
        const readOnly = ctx.services.store.readOnly();
        if (readOnly.on) return { enabled: false, reason: `Read-only: ${readOnly.reason ?? ''}`.trim() };
      }
      const own = command.enabled ? command.enabled(ctx) : true;
      return own === true ? { enabled: true } : { enabled: false, reason: own };
    },

    async run(id, ctx, confirm) {
      const command = resolved(id);
      if (!command) return refused(unknown(id));
      const state = registry.state(id, ctx);
      if (!state.enabled) {
        return refused({
          code: !isAvailable(command) ? UNAVAILABLE_CODE : command.writes && ctx.services.store.readOnly().on ? 'READ_ONLY' : 'COMMAND_DISABLED',
          message: state.reason ?? '', params: { id },
        });
      }
      if (command.irreversible) {
        // Said before it runs; without anyone to ask, it does not run. A "no" is not an error to show.
        if (!confirm) return refused({ code: 'COMMAND_UNCONFIRMED', message: command.irreversible(ctx), params: { id } });
        if (!(await confirm(command.irreversible(ctx), command))) return refused({ code: 'COMMAND_CANCELLED', message: '', params: { id } });
      }
      try {
        await command.run(ctx);
        return ok(undefined);
      } catch (error) {
        // A business refusal is an answer to show, not a failure of the application.
        const refusal = (error as { refusal?: Refusal } | null)?.refusal;
        if (refusal && typeof refusal.code === 'string') return refused(refusal);
        throw error;
      }
    },

    shortcuts() {
      const map = new Map<string, string[]>();
      for (const id of commands.keys()) {
        const shortcut = normalizeShortcut(resolved(id)!.shortcut ?? '');
        if (!shortcut) continue;
        const ids = map.get(shortcut);
        if (ids) ids.push(id);
        else map.set(shortcut, [id]);
      }
      return map;
    },

    shortcutConflicts() {
      const conflicts: { shortcut: string; ids: string[] }[] = [];
      for (const [shortcut, ids] of registry.shortcuts()) {
        const clash = ids.filter((id, index) => ids.some((other, otherIndex) => {
          if (index === otherIndex) return false;
          const a = resolved(id)!.views;
          const b = resolved(other)!.views;
          return !a || !b || a.length === 0 || b.length === 0 || a.some((view) => b.includes(view));
        }));
        if (clash.length > 1) conflicts.push({ shortcut, ids: clash });
      }
      return conflicts;
    },

    commandForKey(stroke, ctx) {
      const shortcut = shortcutOfKey(stroke);
      if (!shortcut) return undefined;
      const ids = registry.shortcuts().get(shortcut) ?? [];
      // A command of the view shown wins over a global one.
      const candidates = ids.filter((id) => inView(resolved(id)!, ctx.view) && isAvailable(resolved(id)!));
      return candidates.find((id) => (resolved(id)!.views?.length ?? 0) > 0) ?? candidates[0];
    },

    menu(ids, ctx) {
      const items: MenuItem[] = [];
      for (const id of ids) {
        if (id === '-') {
          // No separator first, nor two in a row.
          if (items.length > 0 && items[items.length - 1]!.kind !== 'separator') items.push({ kind: 'separator' });
          continue;
        }
        const command = resolved(id);
        if (!command || command.hidden || !inView(command, ctx.view) || !isAvailable(command)) continue;
        const state = registry.state(id, ctx);
        const shortcut = normalizeShortcut(command.shortcut ?? '');
        items.push({
          kind: 'command', id, label: registry.label(id, ctx), enabled: state.enabled,
          ...(shortcut ? { shortcut } : {}), ...(command.group ? { group: command.group } : {}),
          ...(state.reason ? { reason: state.reason } : {}),
        });
      }
      while (items.length > 0 && items[items.length - 1]!.kind === 'separator') items.pop();
      return items;
    },
  };
  return registry;
}
