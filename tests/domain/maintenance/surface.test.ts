import { describe, expect, it } from 'vitest';
import {
  controlCommandId, controlLabel, controlTarget, shellSettingKeys, SHELL_SETTINGS, surfaceControls, surfaceProblems, visibleTabs, type CommandSurface,
} from '../../../src/domain/maintenance/surface';

const SURFACE: CommandSurface = {
  tabs: [
    {
      id: 'home', label: 'Home',
      groups: [{
        id: 'nav', label: 'Navigate',
        controls: [
          { id: 'open', label: 'Schedule', view: 'schedule', large: true }, '-',
          { id: 'refresh', label: 'Refresh', command: 'maintenance.refreshView', dynamicLabel: 'Refresh {view}' },
          { id: 'undo', label: 'Undo', command: 'core.undo' },
          { id: 'lines', label: 'Update from first', command: 'grid.fill', args: { from: 'first' } },
          { id: 'parts', label: 'Parts', list: 'part' }, { id: 'prefs', label: 'Settings', page: 'settings' },
          { id: 'freeze', label: 'Freeze', replacedBy: 'Pinned columns of the grid' },
        ],
      }],
    },
    { id: 'gantt', label: 'Gantt', views: ['gantt'], groups: [{ id: 'g', label: 'Gantt', controls: [{ id: 'zoom', label: 'Zoom', command: 'gantt.zoom' }] }] },
  ],
};
const KNOWN = {
  command: (id: string) => ['maintenance.refreshView', 'core.undo', 'grid.fill', 'gantt.zoom'].includes(id),
  view: (id: string) => id === 'schedule', entity: (key: string) => key === 'part', page: (id: string) => id === 'settings',
};

describe('command surface declared by the pack (ribbon, F-APP-38)', () => {
  it('F-APP-38 C-APP-39 every control keeps its place and says what it does', () => {
    const placed = surfaceControls(SURFACE);
    expect(placed.map((p) => `${p.tab.id}/${p.group.id}/${p.control.id}`)).toEqual([
      'home/nav/open', 'home/nav/refresh', 'home/nav/undo', 'home/nav/lines', 'home/nav/parts', 'home/nav/prefs', 'home/nav/freeze', 'gantt/g/zoom',
    ]);
    expect(placed.map((p) => controlTarget(p.control))).toEqual(['view', 'command', 'command', 'command', 'list', 'page', 'replaced', 'command']);
  });

  it('F-APP-38 R-APP-13 a control that passes nothing along is the command it names; any other gets a command of its own, found in the palette', () => {
    const ids = Object.fromEntries(surfaceControls(SURFACE).map((p) => [p.control.id, controlCommandId(p.control)]));
    expect(ids).toEqual({
      open: 'menu.open', refresh: 'menu.refresh', undo: 'core.undo', lines: 'menu.lines', parts: 'menu.parts', prefs: 'menu.prefs', freeze: 'menu.freeze', zoom: 'gantt.zoom',
    });
  });

  it('F-APP-07 R-APP-14 a contextual tab shows in front of its view only', () => {
    expect(visibleTabs(SURFACE, 'schedule').map((tab) => tab.id)).toEqual(['home']);
    expect(visibleTabs(SURFACE, 'gantt').map((tab) => tab.id)).toEqual(['home', 'gantt']);
    expect(visibleTabs(SURFACE, undefined).map((tab) => tab.id)).toEqual(['home']);
  });

  it('F-APP-08 C-APP-72 the label of "Refresh" names the view in front', () => {
    const refresh = surfaceControls(SURFACE)[1]!.control;
    expect(controlLabel(refresh, 'Gantt')).toBe('Refresh Gantt');
    expect(controlLabel(refresh, undefined)).toBe('Refresh');
    // The pack may name a view otherwise in that label: "Refresh Schedule" on both Schedules of the Tracker.
    const named = { ...refresh, viewNames: { pnSchedule: 'Schedule' } };
    expect(controlLabel(named, 'PN Level Schedule', 'pnSchedule')).toBe('Refresh Schedule');
    expect(controlLabel(named, 'Agenda', 'agenda')).toBe('Refresh Agenda');
    expect(controlLabel(surfaceControls(SURFACE)[0]!.control, 'Gantt')).toBe('Schedule');
  });

  it('F-APP-38 a surface that names something that does not exist says which control', () => {
    expect(surfaceProblems(SURFACE, KNOWN)).toEqual([]);
    const broken: CommandSurface = {
      tabs: [{
        id: 't', label: 'T',
        groups: [{
          id: 'g', label: 'G',
          controls: [
            { id: 'a', label: 'A', command: 'nope' }, { id: 'a', label: '', view: 'nope' }, { id: 'b', label: 'B' },
            { id: 'c', label: 'C', list: 'nope' }, { id: 'd', label: 'D', page: 'nope' },
          ],
        }],
      }],
    };
    expect(surfaceProblems(broken, KNOWN).map((p) => `${p.control}:${p.code}`)).toEqual([
      'a:unknownCommand', 'a:duplicate', 'a:noLabel', 'a:unknownView', 'b:noTarget', 'c:unknownEntity', 'd:unknownPage',
    ]);
  });

  it('C-APP-23 C-APP-24 the settings the shell reads are those the pack names, else its own', () => {
    expect(shellSettingKeys(undefined)).toEqual(SHELL_SETTINGS);
    expect(shellSettingKeys({ settings: { developer: 'Tracker_DeveloperMode', perf: 'Tracker_Perf' } })).toEqual({
      developer: 'Tracker_DeveloperMode', perf: 'Tracker_Perf', logLines: 'shell.logLines', backups: 'shell.backupCopies',
    });
  });
});
