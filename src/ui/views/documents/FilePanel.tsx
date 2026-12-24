// The tabs the documents add to the drawer of a record: "File" on a record
// that holds a document (its state, where it is filed, Attach / Link / Open /
// Replace / Detach — F-IMP-16, F-IMP-17) and "Quote" on a line that
// designates a quote (R-IMP-68: what the line no longer shares with it).
import type { JSX } from 'preact';
import { documentOptions } from '../../../application/documents/context';
import { holderView } from '../../../application/documents/holders';
import { designatingLines, designationOf, quoteLabel, quoteState, quoteStateText } from '../../../application/documents/quotes';
import { holderOf } from '../../../domain/documents/options';
import { Button } from '../../kit/Button';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import type { RecordPanelProps } from '../../shell/plugins';
import { attach, detach, open, replace } from './gestures';
import { documentDialogs, libraryFor, libraryOrNone, servicesOf, useLibrary } from './state';

export const holdsFile = (app: App, entity: string): boolean => holderOf(documentOptions(app.ws), entity) !== undefined;
export const fileCount = (app: App, entity: string, id: string): number | undefined => {
  const holder = holderOf(documentOptions(app.ws), entity);
  const rec = holder ? app.ws.store.table(entity).get(id) : undefined;
  return holder && rec && String(rec[holder.pathField] ?? '').trim().length > 0 ? 1 : undefined;
};
export const designates = (app: App, entity: string): boolean =>
  (documentOptions(app.ws)?.holders ?? []).some((holder) => holder.quote?.designation?.entity === entity);

export function FilePanel({ entity, id }: RecordPanelProps): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  useLibrary(app);
  const services = servicesOf(app);
  const { t } = services.i18n;
  const view = holderView(services, libraryOrNone(app), { entity, id });
  if (!view) return null;
  const target = { entity, id };
  const readOnly = app.ws.store.readOnly();
  const locked = readOnly.on ? app.t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false;
  const info = view.state === 'present' ? libraryFor(app)?.info(view.path) : undefined;
  const state = view.holder.quote ? quoteState(services, entity, view.rec) : undefined;
  const lines = view.holder.quote ? designatingLines(services, entity, id) : [];
  const filed = view.path.length > 0;
  const stored = filed && view.state !== 'link' && view.state !== 'external';
  return (
    <div class="documents-panel" data-testid="documents-panel" data-state={view.state}>
      <p class="documents-panel__state" data-testid="documents-state">{t(`documents.state.${view.state}`)}</p>
      {filed ? (
        <dl class="documents-panel__facts">
          <dt>{t(view.state === 'link' ? 'documents.link' : 'documents.path')}</dt>
          <dd data-testid="documents-path">{view.path}</dd>
          {info ? <dd class="muted">{t('documents.size', { size: Math.max(1, Math.round(info.size / 1024)), day: info.storedOn.slice(0, 10) })}</dd> : null}
        </dl>
      ) : null}
      <div class="documents-panel__tools">
        {!filed ? <Button icon="plus" variant="primary" disabled={locked} onClick={() => void attach(app, target)} data-testid="documents-attach">{t('documents.attach')}</Button> : null}
        {!filed ? <Button disabled={locked} onClick={() => documentDialogs.set({ link: target })} data-testid="documents-link">{t('documents.link')}</Button> : null}
        {filed ? <Button variant="primary" onClick={() => void open(app, target)} data-testid="documents-open">{t('documents.open')}</Button> : null}
        {stored ? <Button disabled={locked} onClick={() => void replace(app, target)} data-testid="documents-replace">{t('documents.replace')}</Button> : null}
        {filed ? <Button disabled={locked} onClick={() => void detach(app, target)} data-testid="documents-detach">{t('documents.detach')}</Button> : null}
      </div>
      {state ? (
        <p class="documents-panel__quote" data-testid="documents-quote-state">
          {t('documents.quote.word')} {quoteLabel(services, entity, view.rec)} — {quoteStateText(services, state)}
        </p>
      ) : null}
      {lines.length > 0 ? <p class="muted" data-testid="documents-designated">{t('documents.designation.by', { lines: lines.join(', ') })}</p> : null}
    </div>
  );
}

/** R-IMP-68: on a line that names a quote — Valid, Expired, Missing, Changed, and which amounts differ. */
export function DesignationPanel({ entity, id }: RecordPanelProps): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  const services = servicesOf(app);
  const rec = app.ws.store.table(entity).get(id);
  const designation = rec ? designationOf(services, entity, rec) : undefined;
  if (!designation) return null;
  return (
    <div class="documents-panel" data-testid="designation-panel" data-status={designation.status}>
      {designation.status === '' ? <p class="muted">{services.i18n.t('documents.designation.none')}</p> : (
        <>
          <p class="documents-panel__state" data-testid="designation-status">{designation.statusText}</p>
          <p data-testid="designation-detail">{designation.detail}</p>
          {designation.quoteId ? <Button onClick={() => app.openRecord(quoteEntityOf(app, entity), designation.quoteId)} data-testid="designation-open">{services.i18n.t('documents.open')}</Button> : null}
        </>
      )}
    </div>
  );
}

function quoteEntityOf(app: App, lineEntity: string): string {
  return (documentOptions(app.ws)?.holders ?? []).find((holder) => holder.quote?.designation?.entity === lineEntity)?.entity ?? lineEntity;
}
