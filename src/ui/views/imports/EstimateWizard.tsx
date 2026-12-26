// A structured import, step by step in one window (F-IMP-04..13): the file
// and the project, how the file is compared when the project has another
// one, its columns, its parts, the project steps, then the import with its
// boxes and its report. The steps, their order and every sentence are those
// of the session and of the pack; a folder imported earlier is opened again
// through the same steps, without its file.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  adoptCreatedType, afterTypeEdited, estimateProjects, estimateReportText, estimateSpec, exportEstimateReport, mappingLines, readEstimateSource, reopenEstimate, startEstimate, storedFolders,
  typeSeedOfColumn, unchangedMessage,
} from '../../../application/imports/estimate';
import { commitEstimate, type EstimateOutcome } from '../../../application/imports/estimate-commit';
import { estimateSay } from '../../../application/imports/estimate-world';
import { folderLine, updateChoice } from '../../../domain/imports/estimate-entries';
import { optionCount } from '../../../domain/imports/estimate-info';
import type { EstimateSession } from '../../../domain/imports/estimate-session';
import {
  ADDITIONAL_KEY, changesText, importSummary, importText, nextCaption, optionCaption, optionEnabled, screenText, screenTitle, sourceText, stageLabels, stageOf, updateKey,
  type OptionName,
} from '../../../domain/imports/estimate-wizard';
import type { Result } from '../../../domain/model/records';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { ColumnsScreen, PartsScreen, StepsScreen, UncheckedScreen } from './EstimateScreens';
import { servicesOf } from './state';

const OPTIONS: OptionName[] = ['add', 'replace', 'remove'];

/** F-IMP-07: the form of a type opened from the steps - a new one for a column, or the one a column is mapped to. */
type TypeForm =
  | { kind: 'new'; columnKey: string; projectStep: boolean; known: string[] }
  | { kind: 'edit'; columnKey: string; typeId: string; version: number };

export function EstimateWizard({ specId, edit, project, folder, onClose }: { specId: string; edit?: boolean; project?: string; folder?: string; onClose(): void }): JSX.Element | null {
  const app = useApp();
  useDataVersion();
  const services = servicesOf(app);
  const spec = estimateSpec(app.ws.config, specId);
  const [session, setSession] = useState<EstimateSession | null>(null);
  const [outcome, setOutcome] = useState<EstimateOutcome | null>(null);
  const [, redraw] = useState(0);
  const [typeForm, setTypeForm] = useState<TypeForm | null>(null);
  const drawer = useUi((snapshot) => snapshot.drawer);
  // The form of the type was closed: what it saved comes back to the steps.
  useEffect(() => {
    if (!spec || !session || !typeForm) return;
    const entity = spec.model.type.entity;
    const created = typeForm.kind === 'new' ? app.ws.store.table(entity).all().find((rec) => !typeForm.known.includes(rec.id)) : undefined;
    // Once saved, the form of a new record shows the record: the steps take over again.
    if (created && drawer?.mode === 'record' && drawer.entity === entity && drawer.id === created.id) { app.closeDrawer(); return; }
    if (drawer !== null) return;
    const note = typeForm.kind === 'new'
      ? (created ? adoptCreatedType(spec, session, typeForm.columnKey, created, typeForm.projectStep) : '')
      : app.ws.store.version(entity, typeForm.typeId) !== typeForm.version || !app.ws.store.table(entity).get(typeForm.typeId) ? afterTypeEdited(session, typeForm.typeId) : '';
    if (note !== '') session.notice = note;
    setTypeForm(null);
  }, [drawer, typeForm]);
  // R-CFG-45: asked on the file of a project (Edit of a line of the setup guide), the folder is opened again at once.
  useEffect(() => {
    if (!spec || !edit || !project || !folder) return;
    const started = reopenEstimate(services, spec, project, folder);
    if (started.ok) setSession(started.value); else app.notifier.note(started.refusal.message, { level: 'warning' });
  }, []);
  if (!spec) return null;
  const say = estimateSay(services, spec);
  const changed = (): void => redraw((n) => n + 1);
  const warn = (text: string): void => app.notifier.note(text, { level: 'warning' });
  const open = (started: Result<EstimateSession>): void => { if (started.ok) setSession(started.value); else warn(started.refusal.message); };

  const pick = async (event: Event): Promise<void> => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const read = readEstimateSource(app.plugins, services, spec, { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    if (!read.ok) { warn(app.say(read.refusal)); return; }
    const started = startEstimate(services, spec, read.value);
    // R-CFG-45: the project the import was asked on is chosen first; the Source screen may still change it.
    if (started.ok && project) started.value.setProject(project);
    open(started);
  };
  const cancel = (): void => {
    if (session && !outcome) app.notifier.note(say(session.catalogChanged ? 'EST_CANCELLED_KEPT' : 'EST_CANCELLED'));
    onClose();
  };
  const next = (): void => {
    if (!session) return;
    const result = session.next();
    if (result === 'unchanged') { app.notifier.note(unchangedMessage(session)); onClose(); return; }
    if (result === 'done') {
      const done = commitEstimate(services, spec, session);
      if (!done.ok) { session.notice = done.refusal.message; changed(); return; }
      setOutcome(done.value);
      app.notifier.note(done.value.title);
      return;
    }
    changed();
  };
  // F-IMP-07 (Imp_EceSource.NewTypeForColumn, EditTypeOfColumn): the form of the type is the one of the catalogue, opened filled in
  // from the column; the steps step aside while it is open and come back with what was saved (mapped, or said when inactive).
  const newType = (projectStep: boolean) => (columnKey: string): void => {
    const seeded = typeSeedOfColumn(services, spec, session!, columnKey, projectStep);
    if (!seeded.ok) { warn(seeded.refusal.message); return; }
    const entity = spec.model.type.entity;
    setTypeForm({ kind: 'new', columnKey, projectStep, known: app.ws.store.table(entity).all({ includeDeleted: true }).map((rec) => rec.id) });
    app.openCreate(entity, seeded.value.values);
  };
  const editType = (columnKey: string, typeId: string): void => {
    const entity = spec.model.type.entity;
    setTypeForm({ kind: 'edit', columnKey, typeId, version: app.ws.store.version(entity, typeId) });
    app.openRecord(entity, typeId);
  };
  const copy = (text: string): void => { void navigator.clipboard?.writeText(text).then(() => app.notifier.note(app.t('imports.report.copied'))); };

  if (outcome) {
    const footer = (
      <>
        <Button onClick={() => copy(estimateReportText(outcome))}>{app.t('imports.report.copy')}</Button>
        <Button onClick={() => app.notifier.note(app.t('imports.report.exported', { file: exportEstimateReport(app.env.files, services, spec, outcome) }))}>{app.t('imports.report.export')}</Button>
        <Button variant="primary" onClick={onClose}><span data-autofocus data-testid="estimate-close">{say('EST_WIZ_CLOSE')}</span></Button>
      </>
    );
    return (
      <Dialog title={outcome.title} onClose={onClose} wide testId="estimate-wizard" footer={footer}>
        <pre class="imports__report" data-testid="estimate-report">{outcome.report}</pre>
      </Dialog>
    );
  }

  // The form of a type is open: the steps wait behind it, with their answers.
  if (typeForm) return null;

  if (!session) {
    const folders = edit ? storedFolders(services, spec) : [];
    return (
      <Dialog title={edit ? say('EST_WIZ_EDIT_TITLE') : `${say('EST_WIZ_CAPTION')} — ${screenTitle('source', say)}`} onClose={onClose} wide testId="estimate-wizard" footer={<Button onClick={onClose}>{say('EST_WIZ_CANCEL')}</Button>}>
        {spec.description && <p class="imports__muted">{spec.description}</p>}
        {!edit && (
          <label class="field__label" style={{ display: 'block' }}>{say('EST_WIZ_FILE')}{' '}
            <input type="file" accept=".xlsx,.xlsm" data-testid="estimate-file" onChange={(event) => { void pick(event); }} />
          </label>
        )}
        {edit && folders.length === 0 && <p>{say('EST_WIZ_EDIT_NONE')}</p>}
        {edit && folders.map((folder, at) => (
          <div key={`${folder.project}|${folder.folder}`}>
            <Button onClick={() => open(reopenEstimate(services, spec, folder.project, folder.folder))}><span data-testid={`estimate-folder-${at}`}>{say('EST_WIZ_EDIT_LINE', folder)}</span></Button>
          </div>
        ))}
      </Dialog>
    );
  }

  const { screen, content, plan, info } = session;
  const hasRows = screen === 'parts' ? session.partsAsked.asked.length > 0 : screen === 'steps' ? session.stepsAsked.length > 0 : true;
  const counts = session.changeCounts();
  const caution = plan ? plan.describeAddedAndRemoved() : '';
  const summary = plan && info ? importSummary({
    fileName: content.fileName, sheetName: content.sheetName, project: plan.project, mode: plan.describeMode(), existingRows: plan.existingRowCount(), fileRows: plan.fileRowCount(),
    newRows: plan.rowsToAdd.length, differentRows: plan.rowsToReplace.length, unchangedRows: plan.rowsUnchanged.length, goneRows: plan.rowsToRemove.length,
    untouchedRows: plan.rowsUntouched.length, leftOut: plan.describeLeftOut(session.kind === 'first'), infoLine: info.summaryLine(), hasCaution: caution !== '',
    updateKept: plan.describeUpdateKept(false, false), undoable: true,
  }, say) : '';
  const changes = plan && info ? changesText(caution, [...plan.describeChanges(), ...info.describeChanges()].join('\n'), say) : '';
  const notes = [...content.windowNotes, ...content.warnings];
  const sourceCopy = [sourceText(content, content.columns.length, content.partRows.length, content.generalRows.length + content.quietRows.length, session.imposed ? session.project : '', say),
    `${say('EST_WIZ_PROJECT')}${session.project}`, ...mappingLines(session), ...notes].join('\n');
  const unchanged = screen === 'import' && session.kind === 'unchanged';

  const footer = (
    <>
      <Button onClick={cancel}><span data-testid="estimate-cancel">{say(unchanged ? 'EST_WIZ_CLOSE' : 'EST_WIZ_CANCEL')}</span></Button>
      {screen === 'source' && <Button onClick={() => copy(sourceCopy)}>{say('EST_WIZ_COPY')}</Button>}
      {screen === 'import' && <Button onClick={() => copy(session.kind === 'options' ? `${summary}\n\n${changes}` : summary)}>{say('EST_WIZ_COPY')}</Button>}
      {screen !== 'source' && <Button onClick={() => { session.back(); changed(); }}><span data-testid="estimate-back">{say('EST_WIZ_BACK')}</span></Button>}
      {!unchanged && <Button variant="primary" onClick={next}><span data-testid="estimate-next">{nextCaption(screen, say)}</span></Button>}
    </>
  );

  return (
    <Dialog title={`${say('EST_WIZ_CAPTION')} — ${screenTitle(screen, say)}`} onClose={cancel} wide testId="estimate-wizard" footer={footer}>
      <ol class="imports__steps">
        {stageLabels(say).map((label, at) => <li key={label} class={`imports__step${at === stageOf(screen) ? ' imports__step--current' : ''}`} aria-current={at === stageOf(screen) ? 'step' : undefined}>{label}</li>)}
      </ol>
      {session.notice !== '' && <p class="imports__warning" style={{ whiteSpace: 'pre-wrap' }} data-testid="estimate-notice">{session.notice}</p>}

      {screen === 'source' && (
        <div class="stack">
          <p style={{ whiteSpace: 'pre-wrap' }} data-testid="estimate-source">{sourceText(content, content.columns.length, content.partRows.length, content.generalRows.length + content.quietRows.length, session.imposed ? session.project : '', say)}</p>
          {!session.imposed && (
            <label class="field__label" style={{ display: 'block' }}>{say('EST_WIZ_PROJECT')}
              <select class="input" value={session.project} data-testid="estimate-project" onChange={(event) => { session.setProject((event.target as HTMLSelectElement).value); changed(); }}>
                <option value="" />
                {estimateProjects(services, spec).map((project) => <option key={project.number} value={project.number}>{project.label}</option>)}
              </select>
            </label>
          )}
          {notes.length > 0 && <div><strong>{say('EST_WIZ_WARNINGS')}</strong><ul data-testid="estimate-warnings">{notes.map((note) => <li key={note}>{note}</li>)}</ul></div>}
          <p class="imports__muted">{say('EST_WIZ_HELP_SOURCE')}</p>
        </div>
      )}

      {screen === 'folder' && (
        <div class="stack" data-testid="estimate-folders">
          <p>{say('EST_WIZ_FOLDER_TEXT', { project: session.project, file: content.fileName })}</p>
          {[...session.others.map((folder) => ({ key: updateKey(folder.folder), label: updateChoice(folder.folder, say), detail: say('EST_WIZ_UPDATE_DETAIL', { line: folderLine(folder.folder, folder.rows, folder.cost, say) }) })),
            { key: ADDITIONAL_KEY, label: say('EST_WIZ_ADDITIONAL'), detail: say('EST_WIZ_ADDITIONAL_DETAIL') }].map((choice, at) => (
            <label key={choice.key} style={{ display: 'block' }}>
              <input type="radio" name="estimate-folder" checked={session.folderChoice === choice.key} data-testid={`estimate-choice-${at}`} onChange={() => { session.folderChoice = choice.key; changed(); }} />{' '}
              <strong>{choice.label}</strong><br /><span class="imports__muted">{choice.detail}</span>
            </label>
          ))}
          <p class="imports__muted">{say('EST_WIZ_FOLDER_PANE')} {say('EST_WIZ_HELP_FOLDER')}</p>
        </div>
      )}

      {(screen === 'columns' || screen === 'unchecked' || screen === 'parts' || screen === 'steps') && (
        <div>
          <p>{screenText(screen, session.project, hasRows, say)}</p>
          {screen === 'columns' && <ColumnsScreen session={session} changed={changed} newType={spec.seed ? newType(false) : undefined} editType={editType} />}
          {screen === 'unchecked' && <UncheckedScreen session={session} changed={changed} />}
          {screen === 'parts' && <PartsScreen session={session} changed={changed} />}
          {screen === 'steps' && <StepsScreen session={session} changed={changed} newType={spec.seed ? newType(true) : undefined} />}
          <p class="imports__muted">{say(hasRows || screen === 'unchecked' || screen === 'columns' ? `EST_WIZ_HELP_${screen.toUpperCase()}` : 'EST_WIZ_HELP_NONE')}</p>
        </div>
      )}

      {screen === 'import' && plan && info && (
        <div>
          <p>{unchanged ? unchangedMessage(session) : importText(session.kind, session.project, say)}</p>
          <strong>{say('EST_WIZ_SUMMARY')}</strong>
          <pre class="imports__report" data-testid="estimate-summary">{summary}</pre>
          {session.kind === 'options' && (
            <>
              <div class="imports__choices" style={{ gridTemplateColumns: '1fr' }}>
                {OPTIONS.map((option) => {
                  const rows = option === 'add' ? plan.rowsToAdd.length : option === 'replace' ? plan.rowsToReplace.length : plan.rowsToRemove.length;
                  return (
                    <label key={option}>
                      <input type="checkbox" checked={session.checked[option]} disabled={!optionEnabled(counts[option])} data-testid={`estimate-box-${option}`}
                        onChange={(event) => { session.setBox(option, (event.target as HTMLInputElement).checked); changed(); }} />{' '}
                      {optionCaption(option, optionCount(rows, counts[option] - rows, say), say)}
                    </label>
                  );
                })}
              </div>
              <strong>{say('EST_WIZ_CHANGES')}</strong>
              <pre class="imports__report" data-testid="estimate-changes">{changes}</pre>
            </>
          )}
          <p class="imports__muted">{say(unchanged ? 'EST_WIZ_IMPORT_HELP_UNCHANGED' : session.kind === 'options' ? 'EST_WIZ_IMPORT_HELP_OPTIONS' : 'EST_WIZ_IMPORT_HELP')}</p>
        </div>
      )}
    </Dialog>
  );
}
