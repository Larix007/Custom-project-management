// The windows of the project archives. Archive Projects (F-IMP-21, R-IMP-81,
// C-IMP-51): the closed and deleted projects, a filter when they are many,
// the question that says what leaves, then one file per project and ONE
// gesture. Import Archive (F-IMP-22): what the file brings and what is to
// know before importing — ids already used, links rewritten, columns
// ignored —, then ONE gesture that Undo takes back.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { say } from '../../../application/archive/context';
import { archiveCandidates, archiveProjects, archiveQuestion, filterBeyond } from '../../../application/archive/export';
import { applyImport, type ImportPlan } from '../../../application/archive/import';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';
import { archiveDialogs, libraryFor, servicesOf } from './state';

function ChooseDialog(): JSX.Element {
  const app = useApp();
  const version = useDataVersion();
  const services = servicesOf(app);
  const { t } = services.i18n;
  const candidates = useMemo(() => archiveCandidates(services), [version]);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const close = (): void => archiveDialogs.set({});
  const shown = candidates.filter((item) => item.label.toLowerCase().includes(filter.trim().toLowerCase()));
  const picked = candidates.filter((item) => chosen.includes(item.id));
  const toggle = (id: string): void => setChosen(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  const run = async (): Promise<void> => {
    const title = t('archive.choose.title');
    if (!(await app.notifier.confirm(archiveQuestion(services, picked), { title, yes: t('archive.choose.go') }))) return;
    setBusy(true);
    const done = await archiveProjects(services, { library: libraryFor(app), bundles: app.env.documents?.bundles }, picked.map((item) => item.id), app.t('app.name'));
    setBusy(false);
    if (!done.ok) { void app.notifier.inform(done.refusal.message, { level: 'warning', title }); return; }
    // The files are handed over once the projects left: each was checked before anything was removed.
    for (const file of done.value.files) app.env.files.saveBytes(file.name, file.bytes, file.type);
    close();
    void app.notifier.inform(done.value.text, { title });
  };
  return (
    <Dialog
      title={t('archive.choose.title')} onClose={close} wide testId="archive-choose"
      footer={(
        <>
          <span class="muted archive__count" data-testid="archive-selected">{t('archive.choose.selected', { count: picked.length })}</span>
          <Button onClick={close}>{app.t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy || picked.length === 0} onClick={() => void run()} data-testid="archive-go">{t('archive.choose.go')}</Button>
        </>
      )}
    >
      <p>{say(services.i18n, 'archive.choose.intro')}</p>
      {candidates.length === 0 ? <p class="muted" data-testid="archive-none">{t('archive.choose.none')}</p> : null}
      {candidates.length > filterBeyond(services) ? <SearchInput value={filter} onInput={setFilter} label={t('archive.choose.filter')} placeholder={t('archive.choose.filter')} /> : null}
      <ul class="archive__list">
        {shown.map((item) => (
          <li key={item.id}>
            <label class="archive__item" data-testid="archive-candidate">
              <input type="checkbox" checked={chosen.includes(item.id)} onChange={() => toggle(item.id)} />
              <span class="archive__label">{item.label}</span>
              <span class="muted">{t('archive.choose.rows', { count: item.rows })}</span>
            </label>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function PreviewDialog({ plan }: { plan: ImportPlan }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const { t } = services.i18n;
  const [busy, setBusy] = useState(false);
  const close = (): void => archiveDialogs.set({});
  const run = async (): Promise<void> => {
    setBusy(true);
    const done = await applyImport(services, libraryFor(app), plan);
    setBusy(false);
    close();
    if (!done.ok) void app.notifier.inform(done.refusal.message, { level: 'warning', title: t('archive.import.title') });
    else void app.notifier.inform(done.value.text, { title: t('archive.import.title') });
  };
  return (
    <Dialog
      title={t('archive.import.title')} onClose={close} wide testId="archive-preview"
      footer={<><Button onClick={close}>{app.t('common.cancel')}</Button><Button variant="primary" disabled={busy} onClick={() => void run()} data-testid="archive-import-go">{t('archive.import.go')}</Button></>}
    >
      <p class="archive__question" data-testid="archive-question">{plan.question}</p>
      <table class="archive__table">
        <thead><tr><th>{t('archive.import.table')}</th><th class="archive__number">{t('archive.import.rows')}</th></tr></thead>
        <tbody>
          {plan.counts.filter((item) => item.rows > 0).map((item) => (
            <tr key={item.table} data-testid="archive-count"><td>{item.table}</td><td class="archive__number">{item.rows}</td></tr>
          ))}
        </tbody>
      </table>
      {plan.notes.length > 0 ? (
        <section data-testid="archive-notes">
          <h3 class="archive__heading">{t('archive.import.conflicts')}</h3>
          {plan.notes.map((note, index) => <p key={index} class="archive__note">{note}</p>)}
        </section>
      ) : null}
    </Dialog>
  );
}

export function ArchiveDialogs(): JSX.Element | null {
  const [state, setState] = useState(archiveDialogs.get());
  useEffect(() => archiveDialogs.subscribe(() => setState(archiveDialogs.get())), []);
  if (state.choose) return <ChooseDialog />;
  if (state.preview) return <PreviewDialog plan={state.preview} />;
  return null;
}
