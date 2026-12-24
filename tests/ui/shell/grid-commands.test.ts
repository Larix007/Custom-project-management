import { describe, expect, it } from 'vitest';
import type { Ctx } from '../../../src/application/commands';
import { createGridHub, GRID_ACTIONS, type GridActionId, type GridApi } from '../../../src/ui/kit/grid';
import type { App } from '../../../src/ui/shell/app-model';
import { GRID_MENU_IDS, gridCommands } from '../../../src/ui/shell/grid-commands';
import { SHELL_TEXTS } from '../../../src/ui/shell/texts';

const ctx = {} as Ctx;

function setup() {
  const grids = createGridHub();
  const app = { t: (key: string) => `t:${key}`, grids } as unknown as App;
  const ran: GridActionId[] = [];
  const api: GridApi = {
    can: (action) => (action === 'paste' ? 'Nothing to paste here.' : true),
    run: (action) => void ran.push(action),
    focus: () => undefined,
  };
  return { grids, commands: gridCommands(app), ran, api };
}

describe('the gestures of the grid as commands', () => {
  it('offers one command per gesture of the grid, each with a label in both languages', () => {
    const { commands } = setup();
    expect(commands.map((command) => command.id).sort()).toEqual(GRID_ACTIONS.map((action) => `grid.${action}`).sort());
    for (const action of GRID_ACTIONS) {
      expect(SHELL_TEXTS.en[`gridCommand.${action}`], action).toBeTruthy();
      expect(SHELL_TEXTS.fr[`gridCommand.${action}`], action).toBeTruthy();
    }
    // The menu of a table only names commands that exist.
    const ids = new Set(commands.map((command) => command.id));
    expect(GRID_MENU_IDS.filter((id) => id !== '-' && !ids.has(id))).toEqual([]);
  });

  it('marks as writing the gestures that change data, so that read-only mode disables them', () => {
    const { commands } = setup();
    const writing = commands.filter((command) => command.writes).map((command) => command.id).sort();
    expect(writing).toEqual(['grid.clear', 'grid.cut', 'grid.fillDown', 'grid.fillRight', 'grid.paste']);
  });

  it('carries no shortcut: the keys of the browser copy and paste, in a grid as in a text box', () => {
    for (const command of setup().commands) expect(command.shortcut).toBeUndefined();
  });

  it('is disabled with a reason while no grid is in use, then asks the grid in use', () => {
    const { commands, grids, api, ran } = setup();
    const copy = commands.find((command) => command.id === 'grid.copy')!;
    const paste = commands.find((command) => command.id === 'grid.paste')!;
    expect(copy.enabled!(ctx)).toBe('t:gridCommand.noGrid');
    grids.activate(api);
    expect(copy.enabled!(ctx)).toBe(true);
    expect(paste.enabled!(ctx)).toBe('Nothing to paste here.');
    void copy.run(ctx);
    expect(ran).toEqual(['copy']);
    grids.release(api);
    void copy.run(ctx);
    expect(ran).toEqual(['copy']);
  });
});
