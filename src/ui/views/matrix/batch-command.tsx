// F-SCH-35 (Sch_Ribbon.AddPartsActivities, Smx_HeaderMenu.RunAction): the
// batch creation is a command - from the palette, the command surface, the
// menu of a cell or of a header, whatever the view shown - and its window an
// overlay of the shell. `matrix.batch` takes `{ line?, typeId? }`: the line
// ticked at opening (else the one of the item selected) and a type.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Command, Ctx } from '../../../application/commands';
import { batchLines } from '../../../application/matrix/batch';
import { matrixContext, matrixOptions, type MatrixContext } from '../../../application/matrix/context';
import { lineOf } from '../../../domain/work/model';
import type { App } from '../../shell/app-model';
import { useApp, useDataVersion } from '../../shell/app-context';
import { BatchDialog } from './BatchDialog';

export const BATCH_COMMAND = 'matrix.batch';

interface BatchRequest { sheet: string; rowIds: string[]; rootId?: string; typeId?: string; token: number }

let request: BatchRequest | null = null;
let counter = 0;
const listeners = new Set<() => void>();
const setRequest = (next: BatchRequest | null): void => {
  request = next;
  for (const listener of [...listeners]) listener();
};

/** The sheet the batch adds to: the first whose rows are lines under a root record; none: there is nothing to add for several lines at once. */
export function batchContext(app: Pick<App, 'ws'>): MatrixContext | undefined {
  for (const sheet of matrixOptions(app.ws)?.sheets ?? []) {
    const ctx = matrixContext(app.ws, { options: { sheet: sheet.id } });
    if (ctx && !ctx.root) return ctx;
  }
  return undefined;
}

/** The line the wizard opens on: the one named, else the one of the item selected. */
function lineIdOf(ctx: MatrixContext, c: Ctx): string | undefined {
  const line = c.args?.line as { entity?: string; id?: string } | undefined;
  if (line?.entity === ctx.level.entity && typeof line.id === 'string') return line.id;
  const id = c.selection?.ids.length === 1 ? c.selection.ids[0] : undefined;
  if (id === undefined) return undefined;
  if (c.selection!.entity === ctx.level.entity) return id;
  const item = c.selection!.entity === ctx.work.options.item.entity ? ctx.work.reader.table(ctx.work.options.item.entity).get(id) : undefined;
  const held = item ? lineOf(ctx.work, item) : undefined;
  return held?.level.key === ctx.level.key ? held.id : undefined;
}

export function batchCommands(app: App): Command[] {
  return [{
    id: 'matrix.batch', label: () => app.t('matrix.batch.open'), writes: true, group: 'work',
    available: () => matrixOptions(app.ws) !== undefined && batchContext(app)?.work.options.types !== undefined,
    // Sch_Batch.RunWizard: without a line there is nothing to add to.
    enabled: () => { const ctx = batchContext(app); return ctx && batchLines(ctx).length > 0 ? true : app.t('matrix.batch.noTarget'); },
    run(c) {
      const ctx = batchContext(app);
      if (!ctx) return;
      const line = lineIdOf(ctx, c);
      counter += 1;
      setRequest({ sheet: ctx.sheet.id, rowIds: line ? [line] : [], rootId: c.project ?? app.currentProject(), typeId: typeof c.args?.typeId === 'string' ? c.args.typeId : undefined, token: counter });
    },
  }];
}

/** The window of the command, over whatever is shown. */
export function BatchOverlay(): JSX.Element | null {
  const app = useApp();
  const version = useDataVersion();
  const [, refresh] = useState(0);
  useEffect(() => {
    const listener = (): void => refresh((n) => n + 1);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);
  const open = request;
  const ctx = useMemo(() => (open ? matrixContext(app.ws, { options: { sheet: open.sheet } }) : undefined), [open?.sheet, version]);
  if (!open || !ctx) return null;
  return <BatchDialog key={open.token} ctx={ctx} rowIds={open.rowIds} rootId={open.rootId} typeId={open.typeId} onClose={() => setRequest(null)} />;
}
