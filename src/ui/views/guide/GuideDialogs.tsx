// The two dialogs the steps of a guide offer: the lines of a project created
// from the records no project uses yet (F-SCH-28), and the lead times and the
// start date of a project (F-SCH-23). Each write is ONE gesture.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { guideOf } from '../../../application/guide/context';
import { projectDates, setLeadTimes, type DateOptions } from '../../../application/guide/dates';
import { applyAnchorDate, previewAnchorDate } from '../../../application/planning/anchor-date';
import { createLines, freeSubjects, type LineOptions } from '../../../application/guide/lines';
import { ROLE_ROWS, setSuppliers, supplierTargets, type RolePick, type SupplierTargets } from '../../../application/guide/suppliers';
import { leadInput, leadNames, commonLead } from '../../../domain/guide/leads';
import { recordTitle } from '../../../domain/records/policy';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { DateInput, NumberInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import type { App } from '../../shell/app-model';
import { useApp, useDataVersion } from '../../shell/app-context';
import { guideUi } from './state';
import { useGuideUi } from './GuideWindow';

type LeadLine = ReturnType<typeof projectDates>['rows'][number];

const close = (): void => guideUi.set({ dialog: undefined });

function projectChoices(app: App): { value: string; label: string }[] {
  const def = app.ws.store.entityDef(app.projectEntity);
  if (!def) return [];
  return app.ws.store.table(def.key).all().filter((rec) => !app.ws.store.isHidden(def.key, rec.id)).map((rec) => ({ value: rec.id, label: recordTitle(def, rec, app.ws.store) }));
}

function toggled(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((other) => other !== id) : [...list, id];
}

function LinesDialog({ options, projectId }: { options: LineOptions; projectId?: string }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const projects = projectChoices(app);
  const [project, setProject] = useState<string | null>(projectId ?? (projects.length === 1 ? projects[0]!.value : null));
  const [picked, setPicked] = useState<string[]>([]);
  const free = freeSubjects(ws, options);
  const def = ws.store.entityDef(options.entity)!;
  const add = (): void => {
    if (!project) return;
    const done = createLines(ws, options, project, picked.filter((id) => free.some((row) => row.id === id)), {}, app.gesture('create', def));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    setPicked([]);
    app.notifier.note(t('guide.lines.created', { count: done.value.created.length, noun: def.labelPlural ?? def.label }));
  };
  return (
    <Dialog
      title={t('guide.lines.title', { noun: def.labelPlural ?? def.label })} onClose={close} wide testId="guide-lines"
      footer={<><Button onClick={close}>{t('kit.close')}</Button><Button variant="primary" disabled={!project || picked.length === 0} onClick={add} data-testid="guide-lines-add">{t('guide.lines.add', { count: picked.length })}</Button></>}
    >
      <Field id="guide-lines-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} required>
        <Select id="guide-lines-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} choices={projects} value={project} onChange={setProject} />
      </Field>
      {free.length === 0 ? <p class="dialog__text" data-testid="guide-lines-empty">{t('guide.lines.none')}</p> : (
        <>
          <p class="dialog__text">{t('guide.lines.intro', { count: free.length })}</p>
          <p><Button size="sm" variant="ghost" onClick={() => setPicked(picked.length === free.length ? [] : free.map((row) => row.id))} data-testid="guide-lines-all">{t('guide.lines.all')}</Button></p>
          <ul class="guide__checks">
            {free.map((row) => (
              <li key={row.id}><label><input type="checkbox" checked={picked.includes(row.id)} onChange={() => setPicked(toggled(picked, row.id))} /> {row.title}</label></li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}

function DatesDialog({ options, projectId }: { options: DateOptions; projectId?: string }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const projects = projectChoices(app);
  const [project, setProject] = useState<string | null>(projectId ?? projects[0]?.value ?? null);
  const [picked, setPicked] = useState<string[]>([]);
  const [lead, setLead] = useState('');
  const [anchor, setAnchor] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const dates = project ? projectDates(ws, project, options) : undefined;
  const rows = dates?.rows ?? [];
  const chosen = rows.filter((row) => picked.includes(row.code));
  const shared = commonLead(chosen);
  // C-CFG-51 (Dom_GuideDates.LeadTypesText): several types chosen are named on one line, as many names as fit in 90 characters.
  const leadTypesLine = (names: readonly string[]): string => {
    const { listed, more } = leadNames(names);
    const def = ws.store.entityDef(app.projectEntity);
    const rec = project ? ws.store.table(app.projectEntity).get(project) : undefined;
    const number = String(rec?.[def?.businessKey?.[0] ?? def?.titleField ?? 'id'] ?? '');
    return t('guide.dates.leadTypes', { count: names.length, project: number, names: listed }) + (more > 0 ? t('guide.dates.leadTypesMore', { count: more }) : '');
  };
  const saveLead = (): void => {
    const days = leadInput(lead);
    if (!project || days === undefined) { app.notifier.note(t('guide.dates.leadProblem'), { level: 'warning' }); return; }
    // C-SCH-52: the gesture is named in the history as the pack words it ("Change Lead Time").
    const done = setLeadTimes(ws, project, chosen.map((row) => row.code), days, t('guide.dates.leadGesture'));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(t('guide.dates.leadSaved', { count: done.value.written }));
    setLead('');
  };
  // R-SCH-108: the anchors and the dates calculated are shown with the question; No leaves everything as it was.
  const start = async (): Promise<void> => {
    const target = anchor ?? dates?.anchor ?? options.anchor ?? '';
    if (!project || target === '') return;
    const preview = previewAnchorDate(ws, { projectId: project, anchorId: target, date });
    if (!preview.ok) { void app.notifier.inform(app.say(preview.refusal), { level: 'warning' }); return; }
    const details = [preview.value.heading, preview.value.skipped].filter((part) => part !== '').join('\n');
    if (!(await app.notifier.confirm(`${preview.value.question}\n\n${details}`, { title: t('guide.dates.startGesture') }))) return;
    const done = applyAnchorDate(ws, preview.value, t('guide.dates.startGesture'));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(done.value.text, { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const leadColumns: GridColumn<LeadLine>[] = [
    { id: 'item', title: t('guide.dates.col.item'), kind: 'text', width: 260, value: (row) => row.name },
    { id: 'lead', title: t('guide.dates.col.lead'), kind: 'text', width: 140, value: (row) => row.cell },
    { id: 'after', title: t('guide.dates.col.after'), kind: 'text', width: 260, value: (row) => row.after },
  ];
  // A project whose anchor step is completed has no open row of it: the anchor of the pack stays offered (its date is kept).
  const anchorChoices = dates?.anchors ?? [];
  return (
    <Dialog title={t('guide.dates.title')} onClose={close} wide testId="guide-dates" footer={<Button variant="primary" onClick={close}>{t('kit.close')}</Button>}>
      <Field id="guide-dates-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} required>
        <Select id="guide-dates-project" label={ws.store.entityDef(app.projectEntity)?.label ?? ''} choices={projects} value={project} onChange={(value) => { setProject(value); setPicked([]); setAnchor(null); }} />
      </Field>
      {dates ? <p class="dialog__text" data-testid="guide-dates-summary">{t('guide.dates.summary', { items: dates.activities, start: dates.start })}</p> : null}
      {rows.length === 0 ? <p class="dialog__text" data-testid="guide-dates-empty">{t('guide.dates.none')}</p> : (
        <>
          {/* The types are a table like another (principle B): the rows selected are those whose lead time "Edit" changes. */}
          <DataGrid<LeadLine>
            key={project ?? ''} testId="guide-leads" label={t('guide.dates.title')} columns={leadColumns} rows={rows} rowId={(row) => row.code}
            embedded={{ maxRows: 8 }} stateKey="guide.leads" features={{ fill: false }} onSelectionChange={(codes) => setPicked(codes)}
          />
          {chosen.length > 1 ? <p class="dialog__text" data-testid="guide-lead-types">{leadTypesLine(chosen.map((row) => row.name))}</p> : null}
          <div class="guide__row">
            <Field id="guide-lead" label={t('guide.dates.lead')} help={t(shared >= 0 || chosen.length === 0 ? 'guide.dates.leadNote' : 'guide.dates.leadNoteMixed')}>
              <NumberInput id="guide-lead" value={lead} onInput={setLead} label={t('guide.dates.lead')} placeholder={shared >= 0 ? String(shared) : ''} />
            </Field>
            <Button disabled={chosen.length === 0} onClick={saveLead} data-testid="guide-lead-save">{t('guide.dates.editLead')}</Button>
          </div>
          <div class="guide__row">
            <Field id="guide-anchor" label={t('guide.dates.anchor')}>
              <Select id="guide-anchor" label={t('guide.dates.anchor')} choices={anchorChoices} value={anchor ?? (dates?.anchor || options.anchor) ?? null} onChange={setAnchor} />
            </Field>
            <Field id="guide-start" label={t('guide.dates.date')}>
              <DateInput id="guide-start" value={date} onInput={setDate} label={t('guide.dates.date')} />
            </Field>
            <Button variant="primary" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(date)} onClick={() => void start()} data-testid="guide-start-run">{t('guide.dates.calculate')}</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}

function SuppliersForm({ targets }: { targets: SupplierTargets }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const blank = (): RolePick => ({ supplier: '', share: '' });
  const rowsOf = (picks: readonly RolePick[]): RolePick[] => Array.from({ length: ROLE_ROWS }, (_, index) => picks[index] ?? blank());
  const [picks, setPicks] = useState<Record<string, RolePick[]>>(() => Object.fromEntries(targets.roles.map((state) => [state.role, rowsOf(state.picks)])));
  const source = targets.options.suppliers;
  const def = source ? ws.store.entityDef(source.entity) : undefined;
  const choices = [{ value: '', label: t('guide.suppliers.none') }, ...(def && source ? ws.store.table(def.key).all().filter((rec) => !ws.store.isHidden(def.key, rec.id)).map((rec) => {
    const inactive = source.fields.status !== undefined && String(rec[source.fields.status] ?? '').toLowerCase() === (source.inactive ?? '').toLowerCase();
    return { value: rec.id, label: `${String(rec[source.fields.number] ?? '')} - ${source.fields.name ? String(rec[source.fields.name] ?? '') : ''}${inactive ? ` ${t('guide.suppliers.inactive')}` : ''}` };
  }) : [])];
  const change = (role: string, index: number, patch: Partial<RolePick>): void => setPicks({ ...picks, [role]: picks[role]!.map((pick, at) => (at === index ? { ...pick, ...patch } : pick)) });
  const save = (): void => {
    const done = setSuppliers(ws, targets, picks, t('guide.suppliers.gesture', { count: targets.written.length }));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(t('guide.suppliers.saved', { count: targets.written.length, created: done.value.created, erased: done.value.erased }));
    close();
  };
  return (
    <Dialog
      title={t('guide.suppliers.title', { count: targets.written.length })} onClose={close} wide testId="guide-suppliers"
      footer={<><Button onClick={close}>{t('kit.cancel')}</Button><Button variant="primary" onClick={save} data-testid="guide-suppliers-save">{t('kit.ok')}</Button></>}
    >
      {targets.written.length > 1 ? <p class="dialog__text">{t('guide.suppliers.target', { count: targets.written.length, projects: targets.projects })}</p> : null}
      {targets.closed > 0 ? <p class="dialog__text" data-testid="guide-suppliers-closed">{t('guide.suppliers.closed', { count: targets.closed })}</p> : null}
      {targets.roles.map((state) => (
        <fieldset key={state.role} class="guide__choices">
          <legend>{state.label}</legend>
          {picks[state.role]!.map((pick, index) => (
            <div key={index} class="guide__row">
              <Select id={`guide-sup-${state.role}-${index}`} label={`${state.label} ${index + 1}`} choices={choices} value={pick.supplier} onChange={(value) => change(state.role, index, { supplier: value ?? '' })} searchable />
              <NumberInput id={`guide-share-${state.role}-${index}`} value={pick.share} onInput={(value) => change(state.role, index, { share: value })} label={t('guide.suppliers.share')} placeholder="%" />
            </div>
          ))}
          {state.mixed ? <p class="guide__help">{t('guide.suppliers.mixed', { role: state.label })}</p> : null}
        </fieldset>
      ))}
      <p class="guide__help">{t('guide.suppliers.shareNote')}</p>
    </Dialog>
  );
}

function SuppliersDialog({ lines, ids }: { lines?: LineOptions; ids: readonly string[] }): JSX.Element | null {
  const app = useApp();
  const [targets] = useState(() => supplierTargets(app.ws, lines, ids));
  if (!targets.ok) return (
    <Dialog title={app.t('guide.suppliers')} onClose={close} testId="guide-suppliers-refused" footer={<Button variant="primary" onClick={close}>{app.t('kit.close')}</Button>}>
      <p class="dialog__text">{app.say(targets.refusal)}</p>
    </Dialog>
  );
  return <SuppliersForm targets={targets.value} />;
}

/** The dialog a step asked for, if any; the options of each come from the guide of the pack. */
export function GuideDialogs(): JSX.Element | null {
  const app = useApp();
  const ui = useGuideUi();
  const guide = guideOf(app.ws) as ({ lines?: LineOptions; dates?: DateOptions } | undefined);
  if (!ui.dialog || !guide) return null;
  if (ui.dialog.kind === 'suppliers') return <SuppliersDialog lines={guide.lines} ids={ui.dialog.ids ?? []} />;
  if (ui.dialog.kind === 'lines' && guide.lines) return <LinesDialog options={guide.lines} projectId={ui.dialog.projectId} />;
  return ui.dialog.kind === 'dates' && guide.dates ? <DatesDialog options={guide.dates} projectId={ui.dialog.projectId} /> : null;
}
