// "Restore Deleted…" (R-APP-53..56): what was deleted and can come back, one
// line per deletion, with the name of who deleted it and when. Restoring
// brings back the element and everything that was deleted with it.
import type { JSX } from 'preact';
import { useMemo } from 'preact/hooks';
import { deletedLabel, restoreChoices, restoredWith, type RestoreChoice } from '../../../domain/records';
import { restoreDeleted } from '../../../application/records/actions';
import { Button } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp, useDataVersion } from '../../shell/app-context';

export function RestoreDeleted(): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const version = useDataVersion();
  const readOnly = ws.store.readOnly();
  const choices = useMemo(
    () => restoreChoices(ws.store.restoreCandidates(), (entity) => ws.store.entityDef(entity), (def, candidate) => {
      // R-APP-53, R-DAT-39: named as the pack names a deleted record ("PN Level P1 / 123"), else as the lists of choices name it ("P1 - Name").
      const title = def ? deletedLabel(ws.store, def, candidate.rec) : candidate.id;
      const by = candidate.deletedBy.length > 0 ? t('restore.by', { user: candidate.deletedBy }) : '';
      return t('restore.label', { entity: def?.label ?? candidate.entity, title, day: candidate.deletedOn.slice(0, 10), by }).trim();
    }),
    [version],
  );

  const restore = (choice: RestoreChoice): void => {
    const { candidate } = choice;
    const def = ws.store.entityDef(candidate.entity);
    const report = restoreDeleted(ws.store, { entity: candidate.entity, id: candidate.id }, def ? app.gesture('restore', def) : undefined);
    if (!report.ok) {
      void notifier.inform(report.refusal ? app.say(report.refusal) : t('restore.refused'), { level: 'warning' });
      return;
    }
    // R-APP-56: the sentence names what came back as the list named it, never by a technical identifier.
    const title = `${def?.label ?? candidate.entity} ${def ? deletedLabel(ws.store, def, candidate.rec) : candidate.id}`;
    notifier.note(t('restore.done', { label: title, count: restoredWith(report.restored) }), {
      action: { label: t('shell.undo'), run: () => void app.run('core.undo') },
    });
    // R-SCH-59: what was deleted with it and is no longer at its place stays deleted, and is named.
    if (report.stayed && report.stayed.length > 0) {
      void notifier.inform(t('restore.stayed', { count: report.stayed.length, labels: report.stayed.map((stay) => stay.label).join(', ') }), { level: 'warning' });
    }
  };

  const columns: GridColumn<RestoreChoice>[] = [
    { id: 'label', title: t('restore.what'), kind: 'text', width: 460, value: (choice) => choice.label },
    { id: 'entity', title: t('restore.kind'), kind: 'text', width: 140, value: (choice) => ws.store.entityDef(choice.candidate.entity)?.label ?? choice.candidate.entity },
    { id: 'on', title: t('restore.on'), kind: 'date', width: 120, value: (choice) => choice.candidate.deletedOn.slice(0, 10) },
    { id: 'by', title: t('restore.who'), kind: 'text', width: 160, value: (choice) => choice.candidate.deletedBy },
  ];

  return (
    <section class="records records--restore" data-testid="restore-deleted" aria-label={t('restore.title')}>
      <header class="page__header">
        <div>
          {/* The command says "…" (it opens a screen); the screen itself does not. */}
          <h1 class="page__title">{t('restore.title').replace(/…$/, '')}</h1>
          <p class="page__lead">{t('restore.lead')}</p>
        </div>
      </header>
      {readOnly.on ? <p class="page__notice" role="status">{t('readOnly.banner', { reason: readOnly.reason ?? '' })}</p> : null}
      {choices.length === 0 ? (
        <EmptyState icon="restore" title={t('restore.nothing')} text={t('restore.nothingText')} />
      ) : (
        <div class="records__grid">
          <DataGrid<RestoreChoice>
            columns={columns} rows={choices} rowId={(choice) => `${choice.candidate.entity}:${choice.candidate.id}`}
            label={t('restore.title')} selectable={false} testId="grid-restore" frozenCount={1} stateKey="records.restore"
            onOpenRow={(choice) => (readOnly.on ? undefined : restore(choice))}
            rowActions={(choice) => (
              <Button
                size="sm" icon="restore" data-testid="restore-row" onClick={() => restore(choice)}
                disabled={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false}
              >
                {t('common.restore')}
              </Button>
            )}
          />
        </div>
      )}
    </section>
  );
}
