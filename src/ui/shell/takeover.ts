// What the shell does with the files of the documents and with a former
// workbook: the workspace file that carries its attachments (a bundle when
// there are some), and the take-over of the tables of a workbook of the former
// application (F-IMP-24, R-IMP-92 to R-IMP-94) — it replaces the content of
// the workspace, so it is a gesture of the shell: a restore point is taken
// first and undoing it is restoring that point.
import { say } from '../../application/archive/context';
import { planWorkbook, workbookReport, workbookTables } from '../../application/archive/workbook';
import type { Command } from '../../application/commands';
import { packWorkspace, readWorkspaceBytes, restoreFiles } from '../../application/documents/bundle';
import { libraryOf, type Library } from '../../application/documents/library';
import type { BundleEntry } from '../../application/ports/attachments';
import type { Environment } from '../../application/ports/environment';
import { importOverWorkspace } from '../../application/workspace/restore-points';
import { writeReplaced } from './replaced';
import { buildSnapshot } from '../../application/workspace/snapshot';
import { META } from '../../domain/model/kernel';
import type { App } from './app-model';

const libraryFor = (app: App): Library | undefined => (app.env.documents ? libraryOf(app.env.documents.files) : undefined);

/** Hands the workspace to the user: its text, or the bundle that carries the files of its documents beside it. */
export async function saveWorkspaceFile(app: App, file: { fileName: string; text: string }): Promise<string> {
  const bundle = await packWorkspace(app.ws, libraryFor(app), app.env.documents?.bundles, file.text);
  if (!bundle) { app.env.files.saveText(file.fileName, file.text); return file.fileName; }
  const name = file.fileName.replace(/\.json$/i, '') + '.zip';
  app.env.files.saveBytes(name, bundle.bytes, 'application/zip');
  return name;
}

export interface PickedWorkspace {
  name: string;
  text: string;
  files: BundleEntry[];
}

/**
 * Lets the user pick a workspace file, plain or bundled; null when nothing is picked. A bundle
 * that cannot be read gives an empty text: the caller refuses it as any file that is no workspace.
 */
export async function pickWorkspaceIn(env: Pick<Environment, 'files' | 'documents'>): Promise<PickedWorkspace | null> {
  const gateway = env.documents;
  if (!gateway) {
    const file = await env.files.pickText('.json,application/json');
    return file ? { name: file.name, text: file.text, files: [] } : null;
  }
  const picked = await gateway.pickBytes('.json,.zip,application/json,application/zip');
  if (!picked) return null;
  const read = readWorkspaceBytes(gateway.bundles, picked.bytes);
  return read.ok ? { name: picked.name, text: read.value.text, files: read.value.files } : { name: picked.name, text: '', files: [] };
}

/** The files a bundle carried go back to the library of this device. */
export const putBackIn = (env: Pick<Environment, 'documents' | 'clock'>, files: readonly BundleEntry[]): Promise<number> =>
  restoreFiles(env.documents ? libraryOf(env.documents.files) : undefined, files, env.clock);

export const pickWorkspaceFile = (app: App): Promise<PickedWorkspace | null> => pickWorkspaceIn(app.env);
export const putBackFiles = (app: App, files: readonly BundleEntry[]): Promise<number> => putBackIn(app.env, files);

export function takeoverCommands(app: App): Command[] {
  const { ws, env, notifier } = app;
  const t = (key: string, params?: Record<string, unknown>): string => say({ locale: app.locale, t: app.t, has: (name) => app.t(name) !== name }, key, params);
  const services = { ...ws, i18n: { locale: app.locale, t, has: (key: string) => app.t(key) !== key } };
  return [
    {
      // F-IMP-24: the tables of a workbook of the former application, read by their name into this workspace.
      id: 'archive.workbook', label: () => t('archive.command.workbook'), writes: true, group: 'workspace',
      // Not offered where the pack names no workbook of a former application to take over.
      available: () => ws.config.feature<{ workbook?: unknown }>('archive')?.workbook !== undefined,
      async run() {
        const gateway = env.documents;
        if (!gateway) return;
        const title = t('workbook.title');
        const picked = await gateway.pickBytes('.xlsx,.xlsm,.xlsb');
        if (!picked) return;
        const content = /\.xlsb$/i.test(picked.name)
          ? { ok: false as const, refusal: { code: 'WORKBOOK_BINARY', message: t('refusal.WORKBOOK_BINARY', { file: picked.name }), params: {} } }
          : gateway.readWorkbook(picked.bytes);
        if (!content.ok) {
          void notifier.inform(t(`refusal.${content.refusal.code}`, { file: picked.name, ...(content.refusal.params ?? {}) }), { level: 'warning', title });
          return;
        }
        const plan = planWorkbook(services, content.value, picked.name, env.newId);
        if (!plan.ok) { void notifier.inform(plan.refusal.message, { level: 'warning', title }); return; }
        if (!(await notifier.confirm(plan.value.question, { title, yes: t('workbook.go') }))) return;
        await ws.persistence?.flush();
        const snapshot = buildSnapshot(ws.store, ws.clock);
        const tables = workbookTables(services, plan.value, snapshot.tables, env.newId);
        const report = workbookReport(services, plan.value);
        // F-CFG-41 (Set_DataUpdates after Set_Import): the data updates of the pack run again, from the first, on the tables taken over.
        const point = await importOverWorkspace(env, app.booted, { ...snapshot, tables, meta: { ...snapshot.meta, [META.packUpdateDone]: 0 } });
        writeReplaced(env.memory, { direction: 'undo', kind: 'import', point: point.id });
        await app.reload();
        const undo = async (): Promise<void> => {
          const problem = await app.restore(point.id, { direction: 'redo', kind: 'import' });
          if (problem) void notifier.inform(problem, { level: 'warning' });
          else notifier.note(app.t('history.pointRestored'));
        };
        notifier.note(app.t('history.imported'), { duration: 15000, action: { label: app.t('shell.undo'), run: () => void undo() } });
        void notifier.inform(report, { title });
      },
    },
  ];
}
