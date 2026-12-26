// "Templates of the projects" (F-CFG-33, R-CFG-42): each project with the
// template it follows (or the one proposed), what it would receive, and the
// two ways to create what is missing: for the project selected, or for all
// open projects with one question and ONE report.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { allFacts, changeTemplates, createFor, createForAll, overview, preview } from '../../../application/templates/phase-templates';
import { contextOf } from '../../../application/work/context';
import { allDetails, allEnabled, allQuestion } from '../../../domain/templates/guide';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { Select } from '../../kit/Select';
import { useApp, useDataVersion } from '../../shell/app-context';
import { servicesOf } from './state';

type GuideRow = ReturnType<typeof overview>[number];

export function GuideDialog({ onClose }: { onClose(): void }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const services = servicesOf(app);
  const rows = overview(services);
  const [selected, setSelected] = useState(app.currentProject() ?? rows[0]?.id ?? '');
  const [changing, setChanging] = useState(false);
  const row = rows.find((candidate) => candidate.id === selected);
  const facts = allFacts(services);
  const locked = ws.store.readOnly().on;
  const one = (): void => {
    if (!row) return;
    const done = createFor(services, row.id, t('templates.guide.gesture.apply'));
    if (!done.ok) { void app.notifier.inform(done.refusal.message, { title: t('templates.guide.reportTitle'), level: 'warning' }); return; }
    void app.notifier.report(t('templates.guide.reportTitle'), `${done.value.summary}\n\n${done.value.result.message}`.trim());
  };
  const all = async (): Promise<void> => {
    const question = `${allQuestion(facts.open.length, facts.closed, t as never)}\n\n${allDetails(facts.untemplated, facts.proposed, facts.closed, t as never)}`;
    if (!(await app.notifier.confirm(question, { title: t('templates.guide.createAll', { count: facts.open.length }) }))) return;
    const done = createForAll(services, t('templates.guide.gesture.all'));
    void app.notifier.report(t('templates.guide.reportTitle'), done.report);
  };
  const columns: GridColumn<GuideRow>[] = [
    { id: 'project', title: t('templates.guide.col.project'), kind: 'text', width: 200, value: (candidate) => candidate.project },
    { id: 'template', title: t('templates.guide.col.template'), kind: 'text', width: 220, value: (candidate) => candidate.template },
    // The column of the checkpoints shows only where a pack has templates of them.
    ...(rows.some((candidate) => candidate.checkpoints !== '') ? [{ id: 'checkpoints', title: t('templates.guide.col.checkpoints'), kind: 'text', width: 200, value: (candidate: GuideRow) => candidate.checkpoints } satisfies GridColumn<GuideRow>] : []),
    { id: 'items', title: t('templates.guide.col.items'), kind: 'text', width: 220, value: (candidate) => candidate.items },
  ];
  return (
    <Dialog
      title={t('templates.guide.title')} onClose={onClose} wide testId="templates-guide"
      footer={(
        <>
          <Button onClick={() => setChanging(true)} disabled={!row || locked} data-testid="guide-change">{t('templates.guide.change')}</Button>
          <Button onClick={() => void all()} disabled={locked || !allEnabled(facts.open.length)} data-testid="guide-create-all">{t('templates.guide.createAll', { count: facts.open.length })}</Button>
          <Button variant="primary" onClick={one} disabled={!row || locked} data-testid="guide-create">{t('templates.guide.createFor', { project: row?.project ?? '' })}</Button>
          <Button onClick={onClose}>{t('kit.close')}</Button>
        </>
      )}
    >
      <p class="dialog__text">{t('templates.guide.intro')}</p>
      {rows.length === 0 ? <p class="dialog__text">{t('templates.guide.empty')}</p> : (
        // The projects are a table like another (principle B): the active row is the project the buttons act on.
        <DataGrid<GuideRow>
          testId="guide-table" label={t('templates.guide.title')} columns={columns} rows={rows} rowId={(candidate) => candidate.id} selectable={false}
          embedded={{ maxRows: 8 }} stateKey="templates.guide" features={{ fill: false }} activeRowId={row?.id}
          rowAttributes={(candidate) => ({ 'data-testid': `guide-row-${candidate.project}` })}
          onActiveCellChange={(rowId) => { if (rowId) setSelected(rowId); }}
        />
      )}
      <pre class="guide-preview" data-testid="guide-preview">{row ? preview(services, row.id) : t('templates.guide.select')}</pre>
      {changing && row ? <ChangeDialog projectId={row.id} project={row.project} templateId={row.templateId} onClose={() => setChanging(false)} /> : null}
    </Dialog>
  );
}

function ChangeDialog({ projectId, project, templateId, onClose }: { projectId: string; project: string; templateId: string; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const ctx = contextOf(ws);
  const templates = ctx?.options.templates;
  const milestones = ctx?.options.milestones?.templates;
  const root = ctx?.levels[0];
  const record = root ? ws.store.table(root.entity).get(projectId) : undefined;
  const [phase, setPhase] = useState<string | null>(templateId || null);
  const [checkpoint, setCheckpoint] = useState<string | null>(milestones && record ? (String(record[milestones.projectField] ?? '') || null) : null);
  const choices = (entity: string, nameField: string) => ws.store.table(entity).all().filter((rec) => !ws.store.isHidden(entity, rec.id)).map((rec) => ({ value: rec.id, label: String(rec[nameField] ?? rec.id) }));
  const save = (): void => {
    const done = changeTemplates(servicesOf(app), { projectId, templateId: phase ?? '', checkpointTemplateId: milestones ? checkpoint ?? '' : undefined }, t('templates.guide.gesture.assign'));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    onClose();
  };
  return (
    <Dialog
      title={t('templates.guide.changeTitle', { project })} onClose={onClose} testId="guide-change-dialog"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={save} data-testid="guide-change-ok">{t('kit.ok')}</Button></>}
    >
      {templates ? (
        <Field id="guide-phase" label={t('templates.guide.field.template')}>
          <Select id="guide-phase" label={t('templates.guide.field.template')} choices={choices(templates.entity, templates.nameField)} value={phase} onChange={setPhase} clearable />
        </Field>
      ) : null}
      {milestones ? (
        <Field id="guide-checkpoint" label={t('templates.guide.field.checkpoints')}>
          <Select id="guide-checkpoint" label={t('templates.guide.field.checkpoints')} choices={choices(milestones.entity, milestones.nameField)} value={checkpoint} onChange={setCheckpoint} clearable />
        </Field>
      ) : null}
    </Dialog>
  );
}
