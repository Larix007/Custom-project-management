// The help commands: F1 opens the topic that explains where the user is (the
// view of the project shown, else the page), the contents when nothing was
// written for that place; a "?" beside the tabs of a project runs the same
// command; `help.contents` always shows the list of topics. A topic is also
// opened by id (`args.topic`): the links of the topics and the packs' own
// commands use it.
import type { Command, Ctx } from '../../../application/commands';
import { helpOf } from '../../../application/help';
import { hasTopicFor, topicFor, type HelpContext } from '../../../domain/help';
import { openDialogs } from '../../kit/layers';
import type { App } from '../../shell/app-model';
import { helpPanelOf } from './panel-state';

/** Where the user is, as the topics name it. */
export function helpContext(app: App, ctx: Ctx): HelpContext {
  const wanted = typeof ctx.args?.view === 'string' ? ctx.args.view : ctx.view;
  const view = app.allProjectViews().find((candidate) => candidate.id === wanted);
  if (view && (ctx.project !== undefined || typeof ctx.args?.view === 'string')) return { view: view.id, kind: view.kind };
  return { page: wanted };
}

export function helpCommands(app: App): Command[] {
  const { t } = app;
  const panel = helpPanelOf(app);
  const open = (ctx: Ctx): void => {
    const help = helpOf(app.ws, app.locale);
    // Asked from a dialog (F1 in a window): the panel stands in front of it.
    const front = openDialogs() > 0;
    const asked = typeof ctx.args?.topic === 'string' ? ctx.args.topic : undefined;
    if (asked !== undefined) {
      panel.show(help.topics.some((topic) => topic.id === asked) ? asked : undefined, front);
      return;
    }
    const context = helpContext(app, ctx);
    // F1 pressed again on the same page closes the panel, as it opened it - unless the panel was left behind a dialog opened since.
    const target = hasTopicFor(help, context) ? topicFor(help, context)?.id : help.home;
    const now = panel.get();
    if (ctx.args?.toggle === true && now.open && now.topic === target && !now.editing && (now.front === true) === front) panel.close();
    else panel.show(target, front);
  };
  return [
    {
      id: 'help.open', label: () => t('help.cmd.open'), writes: false, group: 'help', shortcut: 'F1', overDialog: true,
      run: (ctx) => open({ ...ctx, args: { toggle: true, ...ctx.args } }),
    },
    { id: 'help.view', label: () => t('help.cmd.view'), writes: false, group: 'help', run: open },
    { id: 'help.contents', label: () => t('help.cmd.contents'), writes: false, group: 'help', run: () => panel.show(undefined, openDialogs() > 0) },
  ];
}
