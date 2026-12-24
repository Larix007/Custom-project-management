// The "documents" kind of view: the records of the view's entity that belong
// to the project shown, on the shared grid, with what the documents add — the
// Doc mark of the file (R-IMP-62: Yes, Gone, Link; a click opens it), the
// state of a quote (C-IMP-39) and, on the lines that designate a quote, its
// status and what differs (R-IMP-68).
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { documentOptions } from '../../../application/documents/context';
import { linkStateOf } from '../../../application/documents/holders';
import { designationOf, quoteState, quoteStateText } from '../../../application/documents/quotes';
import { holderOf, type HolderDef } from '../../../domain/documents/options';
import { compareReceipt } from '../../../domain/documents/quotes';
import type { Rec } from '../../../domain/model/records';
import type { Reader } from '../../../domain/model/reading';
import type { EntityDef } from '../../../domain/model/schema';
import { containerField } from '../../../domain/records';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import type { GridColumn } from '../../kit/grid/types';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import type { Row } from '../records/columns';
import { RecordList } from '../records/RecordList';
import { open } from './gestures';
import { libraryOrNone, servicesOf, useLibrary } from './state';

/** The project a record hangs from: directly, or through the record it is attached to. */
const linkTo = (def: EntityDef | undefined, projectEntity: string): string | undefined =>
  (def ? containerField(def, projectEntity) ?? def.fields.find((field) => field.kind === 'ref' && field.ref === projectEntity)?.key : undefined);

export function projectOf(reader: Reader, entity: string, rec: Rec, projectEntity: string, holder?: HolderDef): string {
  const direct = linkTo(reader.entityDef(entity), projectEntity);
  if (direct && rec[direct]) return String(rec[direct]);
  for (const parent of holder?.parents ?? []) {
    const id = rec[parent.field];
    if (!id) continue;
    if (parent.entity === projectEntity) return String(id);
    const field = linkTo(reader.entityDef(parent.entity), projectEntity);
    const owner = field ? reader.table(parent.entity).get(String(id))?.[field] : undefined;
    if (owner) return String(owner);
  }
  return '';
}

export function DocumentsView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const version = useDataVersion();
  const filesVersion = useLibrary(app);
  const services = servicesOf(app);
  const { t } = services.i18n;
  const def = view.entity ? app.ws.store.entityDef(view.entity) : undefined;
  const options = documentOptions(app.ws);
  const holder = def ? holderOf(options, def.key) : undefined;
  const entity = def?.key ?? '';

  const extraColumns = useMemo((): GridColumn<Row>[] => {
    const columns: GridColumn<Row>[] = [];
    const library = libraryOrNone(app);
    if (holder) {
      const mark = (row: Row): string => t(`documents.mark.${linkStateOf(row.rec[holder.pathField], library)}`);
      columns.push({
        id: 'documents.doc', title: t('documents.col.doc'), kind: 'text', width: 76, align: 'center', aggregate: false,
        value: mark, text: mark,
        render: (row, text) => (text.length === 0 ? null : (
          <button
            type="button" class="documents-mark" data-testid="documents-mark" data-state={linkStateOf(row.rec[holder.pathField], library)}
            title={t(`documents.state.${linkStateOf(row.rec[holder.pathField], library)}`)}
            onClick={(event) => { event.stopPropagation(); void open(app, { entity, id: row.rec.id }); }}
          >{text}
          </button>
        )),
      });
      if (holder.quote) {
        const state = (row: Row): string => { const value = quoteState(services, entity, row.rec); return value ? quoteStateText(services, value) : ''; };
        columns.push({ id: 'documents.state', title: t('documents.col.state'), kind: 'text', width: 110, aggregate: false, value: state, text: state });
      }
    }
    if ((options?.holders ?? []).some((item) => item.quote?.designation?.entity === entity)) {
      const status = (row: Row): string => designationOf(services, entity, row.rec)?.statusText ?? '';
      const detail = (row: Row): string => designationOf(services, entity, row.rec)?.detail ?? '';
      columns.push({ id: 'documents.designation', title: t('documents.col.designation'), kind: 'text', width: 130, aggregate: false, value: status, text: status });
      columns.push({ id: 'documents.detail', title: t('documents.col.detail'), kind: 'text', width: 280, aggregate: false, value: detail, text: detail });
    }
    return columns;
  }, [version, filesVersion, entity, app.locale]);

  const only = useMemo(
    () => (rec: Rec): boolean => projectOf(app.ws.store, entity, rec, app.projectEntity, holder) === projectId,
    [version, entity, projectId],
  );
  // R-IMP-65: quotes are listed by date of receipt, the undated ones last.
  const receivedOn = holder?.quote?.receivedOnField;
  const order = useMemo(
    () => (receivedOn ? (a: Rec, b: Rec): number => compareReceipt(a[receivedOn], b[receivedOn]) : undefined),
    [receivedOn],
  );
  if (!def) return <EmptyState title={app.t('shell.viewNoEntity', { view: view.label })} />;
  // A record created here starts attached to the project when it can be.
  const projectField = linkTo(def, app.projectEntity);
  const readOnly = app.ws.store.readOnly();
  return (
    <RecordList
      entity={def.key} viewColumns={view.columns} testId={`view-${view.id}`} only={only} order={order} extraColumns={extraColumns}
      tools={projectField ? (
        <Button
          icon="plus" size="sm" disabled={readOnly.on ? app.t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false}
          onClick={() => app.openCreate(def.key, { [projectField]: projectId })} data-testid="documents-new"
        >{t('documents.view.new', { label: def.label })}
        </Button>
      ) : undefined}
    />
  );
}
