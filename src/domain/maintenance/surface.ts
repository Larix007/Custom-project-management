// The command surface a pack declares (Tracker ribbon, F-APP-38, C-APP-39):
// tabs, groups and controls in their order, with their labels. A control
// names what it does — a registered command, a view of the project, the list
// of an entity, a page, a setting — and the shell turns it into a command of
// its own, so that every control is found in the palette and takes a
// shortcut. Nothing here knows a pack: the Tracker fills it, the generic pack
// gives a small one.
import { UPKEEP_PREFS } from '../model/preferences';

export interface SurfaceControl {
  /** Identifier of the control, unique in the surface ("Agd_OpenSheet"). */
  id: string;
  label: string;
  /** Runs a registered command, with these arguments. */
  command?: string;
  args?: Record<string, unknown>;
  /** Opens a view of the project in front (ViewDef.id). */
  view?: string;
  /** Opens the list of the records of an entity. */
  list?: string;
  /** Opens a page of the shell ("settings", "preferences", "configuration", "templates"). */
  page?: string;
  section?: string;
  /** A large button of the Tracker ribbon: shown first in its group. */
  large?: boolean;
  /** Screen tip. */
  hint?: string;
  /** The label follows the view in front: "Refresh {view}" (C-APP-72). */
  dynamicLabel?: string;
  /** How the views are named in that label when it is not by their own label: view id → "Gantt" for "Gantt Chart". */
  viewNames?: Record<string, string>;
  /**
   * The Excel behaviour has no meaning here (frozen panes of a sheet, ribbon
   * reload): the control stays in the surface, greyed, and says what replaces it.
   */
  replacedBy?: string;
}

export interface SurfaceGroup {
  id: string;
  label: string;
  /** '-' is a separator. */
  controls: (SurfaceControl | '-')[];
}

export interface SurfaceTab {
  id: string;
  label: string;
  /** Contextual tab: shown only in front of these views (F-APP-07); always when absent. */
  views?: string[];
  groups: SurfaceGroup[];
}

export interface CommandSurface {
  tabs: SurfaceTab[];
}

export interface PlacedControl {
  tab: SurfaceTab;
  group: SurfaceGroup;
  control: SurfaceControl;
}

/** Every control with its place, in the order of the surface. */
export function surfaceControls(surface: CommandSurface): PlacedControl[] {
  const placed: PlacedControl[] = [];
  for (const tab of surface.tabs) {
    for (const group of tab.groups) {
      for (const control of group.controls) if (control !== '-') placed.push({ tab, group, control });
    }
  }
  return placed;
}

/** The prefix of the commands the surface creates for its controls. */
export const SURFACE_PREFIX = 'menu.';

/** The command a control runs: the one it names when it passes nothing along, else one of its own. */
export function controlCommandId(control: SurfaceControl): string {
  const plain = control.command !== undefined && control.args === undefined && control.dynamicLabel === undefined;
  return plain ? control.command! : `${SURFACE_PREFIX}${control.id}`;
}

/** What kind of thing a control does. */
export function controlTarget(control: SurfaceControl): 'command' | 'view' | 'list' | 'page' | 'replaced' | 'none' {
  if (control.replacedBy !== undefined) return 'replaced';
  if (control.command !== undefined) return 'command';
  if (control.view !== undefined) return 'view';
  if (control.list !== undefined) return 'list';
  if (control.page !== undefined) return 'page';
  return 'none';
}

/** The tabs shown in front of a view: the permanent ones, and the contextual ones of that view (F-APP-07). */
export function visibleTabs(surface: CommandSurface, viewId: string | undefined): SurfaceTab[] {
  return surface.tabs.filter((tab) => !tab.views || (viewId !== undefined && tab.views.includes(viewId)));
}

export interface SurfaceKnowledge {
  command(id: string): boolean;
  view(id: string): boolean;
  entity(key: string): boolean;
  page(id: string): boolean;
}

export interface SurfaceProblem {
  control: string;
  code: 'duplicate' | 'noTarget' | 'unknownCommand' | 'unknownView' | 'unknownEntity' | 'unknownPage' | 'noLabel';
  detail: string;
}

/** What is wrong in a declared surface: a control that does nothing, or names something that does not exist. */
export function surfaceProblems(surface: CommandSurface, known: SurfaceKnowledge): SurfaceProblem[] {
  const problems: SurfaceProblem[] = [];
  const seen = new Set<string>();
  for (const { control } of surfaceControls(surface)) {
    const problem = (code: SurfaceProblem['code'], detail: string): void => void problems.push({ control: control.id, code, detail });
    if (seen.has(control.id)) problem('duplicate', control.id);
    seen.add(control.id);
    if (control.label.trim().length === 0) problem('noLabel', control.id);
    switch (controlTarget(control)) {
      case 'none': problem('noTarget', control.id); break;
      case 'command': if (!known.command(control.command!)) problem('unknownCommand', control.command!); break;
      case 'view': if (!known.view(control.view!)) problem('unknownView', control.view!); break;
      case 'list': if (!known.entity(control.list!)) problem('unknownEntity', control.list!); break;
      case 'page': if (!known.page(control.page!)) problem('unknownPage', control.page!); break;
      default: break;
    }
  }
  return problems;
}

/** The label of a control in front of a view: its own, or the dynamic one filled with the name of the view. */
export function controlLabel(control: SurfaceControl, viewLabel: string | undefined, viewId?: string): string {
  const named = (viewId !== undefined ? control.viewNames?.[viewId] : undefined) ?? viewLabel;
  if (control.dynamicLabel === undefined || named === undefined || named.length === 0) return control.label;
  return control.dynamicLabel.replace('{view}', named);
}

/** What the pack says of the shell: the surface, the maintenance options and the wording. */
export interface ShellFeature {
  surface?: CommandSurface;
  /** Version of the application the pack stands for (C-APP-01 to C-APP-03). */
  application?: { title: string; version: string; build?: string };
  /** Names of the workspace files (C-APP-05, C-APP-55). */
  files?: { suffix?: string; copySuffix?: string; blank?: string };
  /** Setting keys the shell reads; the engine's own when absent. */
  settings?: { developer?: string; perf?: string; logLines?: string; backups?: string };
}

/** The setting keys of the shell when the pack names none. */
export const SHELL_SETTINGS = { developer: 'shell.developerMode', perf: 'shell.perfLog', logLines: UPKEEP_PREFS.logLines, backups: UPKEEP_PREFS.backups } as const;

export function shellSettingKeys(feature: ShellFeature | undefined): { developer: string; perf: string; logLines: string; backups: string } {
  return { ...SHELL_SETTINGS, ...(feature?.settings ?? {}) };
}
