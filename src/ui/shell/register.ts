// What the shell itself plugs in: its commands (navigation, history, the
// workspace file, the theme, the gestures of the grid), the history panel and the default lifecycle
// strip of a project.
import { shellCommands } from './commands';
import { gridCommands } from './grid-commands';
import { HistoryPanel } from './HistoryPanel';
import { LifecycleStrip } from './LifecycleStrip';
import type { Register } from './plugins';
import { SurfaceMenu } from './SurfaceMenu';
import { takeoverCommands } from './takeover';
import { upkeepCommands } from './upkeep-commands';

export const register: Register = (plugins) => {
  plugins.commands.register('shell', shellCommands);
  plugins.commands.register('grid', gridCommands);
  // Reset, copy, backup, the demonstration the pack declares, printing, "All commands".
  // With them, the take-over of a workbook of the former application: it replaces the content of the workspace.
  plugins.commands.register('upkeep', (app) => [...upkeepCommands(app), ...takeoverCommands(app)]);
  plugins.projectStrips.register('lifecycle', LifecycleStrip);
  plugins.overlays.register('history', HistoryPanel);
  plugins.overlays.register('surface', SurfaceMenu);
};
