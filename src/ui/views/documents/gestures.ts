// The gestures on the file of a record (F-IMP-16): each asks what
// it must ask first, runs its use case, and says what happened.
import { attachFile, detachFile, holderView, openFile, replaceQuestion, type HolderTarget } from '../../../application/documents/holders';
import type { Refusal } from '../../../domain/model/records';
import type { App } from '../../shell/app-model';
import { libraryFor, libraryOrNone, servicesOf } from './state';

const refuse = (app: App, refusal: Refusal): void => { void app.notifier.inform(refusal.message, { level: 'warning', title: servicesOf(app).i18n.t('documents.file') }); };

/** F-IMP-16, R-IMP-61: picks a file and files it for a record that has none. */
export async function attach(app: App, target: HolderTarget): Promise<void> {
  const services = servicesOf(app);
  const library = libraryFor(app);
  if (!library || !app.env.documents) { app.notifier.note(services.i18n.t('refusal.DOC_NO_STORAGE'), { level: 'warning' }); return; }
  const picked = await app.env.documents.pickBytes('');
  if (!picked) return;
  const filed = await attachFile(services, library, target, picked, 'attach');
  if (!filed.ok) refuse(app, filed.refusal);
  else app.notifier.note(services.i18n.t('documents.attached', { path: filed.value.path }));
}

/** F-IMP-16, R-IMP-63: replaces the file; overwriting the same name is asked first, and said to be final. */
export async function replace(app: App, target: HolderTarget): Promise<void> {
  const services = servicesOf(app);
  const library = libraryFor(app);
  if (!library || !app.env.documents) { app.notifier.note(services.i18n.t('refusal.DOC_NO_STORAGE'), { level: 'warning' }); return; }
  const picked = await app.env.documents.pickBytes('');
  if (!picked) return;
  const question = replaceQuestion(services, target, picked.name);
  if (!question.ok) { refuse(app, question.refusal); return; }
  if (!(await app.notifier.confirm(question.value.text, { title: services.i18n.t('documents.replace') }))) return;
  const filed = await attachFile(services, library, target, picked, 'replace');
  if (!filed.ok) refuse(app, filed.refusal);
  else app.notifier.note(services.i18n.t(filed.value.overwritten ? 'documents.overwritten' : 'documents.attached', { path: filed.value.path }));
}

/** F-IMP-16: clears the link once confirmed; the file stays. */
export async function detach(app: App, target: HolderTarget): Promise<void> {
  const services = servicesOf(app);
  const view = holderView(services, libraryOrNone(app), target);
  if (!view) return;
  if (view.path.length > 0 && !(await app.notifier.confirm(services.i18n.t('documents.detach.confirm', { noun: view.noun, path: view.path }), { title: services.i18n.t('documents.detach') }))) return;
  const done = detachFile(services, target);
  if (!done.ok) refuse(app, done.refusal);
  else app.notifier.note(services.i18n.t('documents.detached'));
}

/** F-IMP-16, R-IMP-62: shows the file, or opens the page of a link. */
export async function open(app: App, target: HolderTarget): Promise<void> {
  const services = servicesOf(app);
  const library = libraryFor(app);
  if (!library || !app.env.documents) { app.notifier.note(services.i18n.t('refusal.DOC_NO_STORAGE'), { level: 'warning' }); return; }
  const opened = await openFile(services, library, target);
  if (!opened.ok) { refuse(app, opened.refusal); return; }
  if (opened.value.kind === 'link') app.env.documents.openLink(opened.value.url);
  else app.env.documents.show(opened.value.file);
}
