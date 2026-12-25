// The commands of the referential screens: where a record is used, replace it
// everywhere, paste a list, import and export one referential, put its
// delivered rows back, verify the configuration. Each acts on the list shown or on the entity it is given.
import type { Command, Ctx } from '../../../application/commands';
import { isReferential, referentialGroups } from '../../../application/referentials/context';
import { canRestoreDelivered, deliveredRows, restoreDelivered } from '../../../application/referentials/defaults';
import { canMerge } from '../../../application/referentials/merge';
import { pasteProfile } from '../../../application/referentials/paste';
import type { App } from '../../shell/app-model';
import { referentialDialogs } from './state';
import { nounOf } from '../../../domain/records';

export const REFERENTIAL_COMMANDS = ['referentials.usage', 'referentials.merge', 'referentials.paste', 'referentials.transfer', 'referentials.restore', 'referentials.check'] as const;

export function referentialCommands(app: App): Command[] {
  const entityOf = (ctx: Ctx): string | undefined => (typeof ctx.args?.entity === 'string' ? ctx.args.entity : ctx.selection?.entity);
  const oneOf = (ctx: Ctx): { entity: string; id: string } | undefined => {
    const entity = entityOf(ctx);
    const ids = Array.isArray(ctx.args?.ids) ? (ctx.args.ids as string[]) : ctx.selection?.entity === entity ? ctx.selection?.ids ?? [] : [];
    return entity && ids.length === 1 ? { entity, id: ids[0]! } : undefined;
  };
  const selectOne = (): string => app.t('referentials.selectOne');
  return [
    {
      id: 'nav.referentials', label: () => app.t('nav.referentials'), writes: false, group: 'navigation',
      enabled: () => (referentialGroups(app.ws).length > 0 ? true : app.t('referentials.none')),
      run: (ctx) => app.navigate({ page: 'referentials', entity: typeof ctx.args?.entity === 'string' ? ctx.args.entity : undefined }),
    },
    {
      id: 'referentials.usage', label: () => app.t('referentials.usage'), writes: false, group: 'referentials',
      enabled: (ctx) => (oneOf(ctx) ? true : selectOne()),
      run: (ctx) => { const one = oneOf(ctx); if (one) referentialDialogs.set({ usage: one }); },
    },
    {
      id: 'referentials.merge', label: () => app.t('referentials.merge'), writes: true, group: 'referentials',
      enabled: (ctx) => { const one = oneOf(ctx); return one && canMerge(app.ws, one.entity) ? true : selectOne(); },
      run: (ctx) => { const one = oneOf(ctx); if (one) referentialDialogs.set({ merge: one }); },
    },
    {
      id: 'referentials.paste', label: () => app.t('referentials.paste'), writes: true, group: 'referentials',
      enabled: (ctx) => { const entity = entityOf(ctx); return entity && pasteProfile(app.ws, entity) ? true : app.t('referentials.paste.notOffered'); },
      run: (ctx) => { const entity = entityOf(ctx); if (entity) referentialDialogs.set({ paste: { entity } }); },
    },
    {
      id: 'referentials.transfer', label: () => app.t('referentials.transfer'), writes: false, group: 'referentials',
      enabled: (ctx) => { const entity = entityOf(ctx); return entity && isReferential(app.ws, entity) ? true : app.t('referentials.none'); },
      run: (ctx) => { const entity = entityOf(ctx); if (entity) referentialDialogs.set({ transfer: { entity } }); },
    },
    {
      // F-CFG-16: the delivered rows of the list come back in one gesture, after a question.
      id: 'referentials.restore', label: () => app.t('referentials.restore'), writes: true, group: 'referentials',
      enabled: (ctx) => { const entity = entityOf(ctx); return entity && canRestoreDelivered(app.ws, entity) ? true : app.t('referentials.restore.notOffered'); },
      run: async (ctx) => {
        const entity = entityOf(ctx);
        const def = entity ? app.ws.store.entityDef(entity) : undefined;
        if (!entity || !def) return;
        const noun = nounOf(def.labelPlural ?? def.label);
        const sure = await app.notifier.confirm(app.t('referentials.restore.confirm', { count: deliveredRows(app.ws, entity).length, noun }), { title: app.t('referentials.restore') });
        if (!sure) return;
        const done = restoreDelivered(app.ws, entity, { label: app.t('referentials.restore.gesture', { noun: def.labelPlural ?? def.label }) });
        if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
        app.notifier.note(app.t('referentials.restore.done', { noun: def.labelPlural ?? def.label }));
      },
    },
    {
      id: 'referentials.check', label: () => app.t('referentials.check'), writes: false, group: 'referentials',
      run: () => referentialDialogs.set({ checks: true }),
    },
  ];
}
