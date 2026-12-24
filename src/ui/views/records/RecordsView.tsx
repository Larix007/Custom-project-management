// The "grid" kind of view: the list of the records of the view's entity that
// belong to the project shown.
import type { JSX } from 'preact';
import { containerField } from '../../../domain/records';
import { EmptyState } from '../../kit/EmptyState';
import { useApp } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import { RecordList } from './RecordList';

export function RecordsView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const def = view.entity ? app.ws.store.entityDef(view.entity) : undefined;
  const container = def ? containerField(def, app.projectEntity) : undefined;
  if (!def) return <EmptyState title={app.t('shell.viewNoEntity', { view: view.label })} />;
  return (
    <RecordList
      entity={def.key} scope={container ? { field: container, id: projectId } : undefined} viewColumns={view.columns}
      testId={`view-${view.id}`}
    />
  );
}
