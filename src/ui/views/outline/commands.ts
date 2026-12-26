// The commands of the breakdown: indent and outdent the selected rows (the
// keys of an outliner, also Tab and Shift+Tab on the title), change them in
// mass, open the options of the WBS codes and of the roll-ups. The toolbar,
// the context menu of the grid and the palette all run these.
import type { Command } from '../../../application/commands';
import { outlineOptions } from '../../../application/outline/context';
import { indentRows, outdentRows } from '../../../application/outline/gestures';
import type { App } from '../../shell/app-model';
import { outlineUi, servicesOf } from './state';

export function outlineCommands(app: App): Command[] {
  const { t } = app;
  const services = servicesOf(app);
  const itemLabel = (): string => {
    const entity = services.config.feature<{ item?: { entity?: string } }>('work')?.item?.entity;
    return (entity ? app.ws.store.entityDef(entity)?.label : undefined) ?? '';
  };
  const keysOf = (args: Record<string, unknown> | undefined): string[] =>
    (Array.isArray(args?.keys) ? (args.keys as string[]) : outlineUi.get().selection?.keys ?? []);
  const ready = (args: Record<string, unknown> | undefined, structural: boolean): true | string => {
    const selection = outlineUi.get().selection;
    if (!selection) return t('outline.noView');
    if (structural && selection.blocked) return selection.blocked;
    return keysOf(args).length > 0 ? true : t('outline.selectRow');
  };
  const move = (indent: boolean): Command => ({
    id: indent ? 'outline.indent' : 'outline.outdent', label: () => t(indent ? 'outline.indent' : 'outline.outdent'), writes: true, group: 'outline',
    shortcut: indent ? 'Alt+Shift+ArrowRight' : 'Alt+Shift+ArrowLeft',
    enabled: (ctx) => ready(ctx.args, true),
    run(ctx) {
      const selection = outlineUi.get().selection;
      if (!selection) return;
      const gesture = { label: t(indent ? 'outline.gesture.indent' : 'outline.gesture.outdent', { label: itemLabel() }) };
      const done = (indent ? indentRows : outdentRows)(services, selection.projectId, keysOf(ctx.args), gesture);
      if (!done.ok) app.notifier.note(app.say(done.refusal), { level: 'warning' });
    },
  });
  return [
    move(true), move(false),
    {
      id: 'outline.addChild', label: () => t('outline.addChild'), writes: true, group: 'outline', shortcut: 'Alt+Shift+Insert',
      enabled: (ctx) => {
        const state = ready(ctx.args, false);
        return state === true && keysOf(ctx.args).length !== 1 ? t('outline.selectOneRow') : state;
      },
      run(ctx) {
        const selection = outlineUi.get().selection;
        const key = keysOf(ctx.args)[0];
        if (selection && key) outlineUi.set({ under: { projectId: selection.projectId, key } });
      },
    },
    {
      id: 'outline.bulkEdit', label: () => t('outline.bulkEdit'), writes: true, group: 'outline',
      enabled: (ctx) => ready(ctx.args, false),
      run(ctx) {
        const selection = outlineUi.get().selection;
        if (selection) outlineUi.set({ bulk: { projectId: selection.projectId, keys: keysOf(ctx.args) } });
      },
    },
    {
      id: 'outline.options', label: () => t('outline.options'), writes: false, group: 'outline',
      enabled: () => (outlineOptions(services) ? true : t('outline.none')),
      run: () => outlineUi.set({ options: true }),
    },
  ];
}
