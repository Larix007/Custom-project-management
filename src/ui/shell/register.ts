// What the shell itself plugs in: its commands (navigation, history, the
// workspace file, the theme, the gestures of the grid), the history panel and the default lifecycle
// strip of a project.
import { shellCommands } from './commands';
import { gridCommands } from './grid-commands';
import { HistoryPanel } from './HistoryPanel';
import { LifecycleStrip } from './LifecycleStrip';
import type { Register } from './plugins';

export const register: Register = (plugins) => {
  plugins.commands.register('shell', shellCommands);
  plugins.commands.register('grid', gridCommands);
  plugins.projectStrips.register('lifecycle', LifecycleStrip);
  plugins.overlays.register('history', HistoryPanel);
};
