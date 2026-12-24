// The windows of the documents: the address of a page kept as the reference of
// a record, and the library of the files of this device with its two limits
// (C-IMP-36: the largest file accepted, the extensions refused).
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { attachLink, claimedKeys } from '../../../application/documents/holders';
import { limitsOf, setLimits } from '../../../application/documents/limits';
import { storageKey } from '../../../domain/documents/paths';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { NumberInput, TextInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';
import { documentDialogs, libraryFor, servicesOf, useLibrary } from './state';

function LinkDialog({ target }: { target: { entity: string; id: string } }): JSX.Element {
  const app = useApp();
  const services = servicesOf(app);
  const { t } = services.i18n;
  const [url, setUrl] = useState('');
  const [problem, setProblem] = useState('');
  const close = (): void => documentDialogs.set({});
  const keep = (): void => {
    const done = attachLink(services, target, url);
    if (!done.ok) { setProblem(done.refusal.message); return; }
    app.notifier.note(t('documents.linked', { path: done.value.path }));
    close();
  };
  return (
    <Dialog
      title={t('documents.link.title')} onClose={close} testId="documents-link-dialog"
      footer={<><Button onClick={close}>{app.t('common.cancel')}</Button><Button variant="primary" onClick={keep} data-testid="documents-link-keep">{app.t('common.ok')}</Button></>}
    >
      <Field id="documents-link-url" label={t('documents.link.prompt')} error={problem || undefined}>
        <TextInput id="documents-link-url" value={url} onInput={(text) => { setUrl(text); setProblem(''); }} autoFocus invalid={problem.length > 0} />
      </Field>
    </Dialog>
  );
}

function LibraryDialog(): JSX.Element {
  const app = useApp();
  useDataVersion();
  useLibrary(app);
  const services = servicesOf(app);
  const { t } = services.i18n;
  const limits = limitsOf(services);
  const library = libraryFor(app);
  const [max, setMax] = useState(String(limits?.maxFileMb ?? ''));
  const [blocked, setBlocked] = useState(limits?.blocked ?? '');
  const [problem, setProblem] = useState('');
  const close = (): void => documentDialogs.set({});
  const files = library?.state() === 'ready' ? library.list() : [];
  const claimed = claimedKeys(services);
  const orphans = files.filter((file) => !claimed.has(storageKey(file.path))).length;
  const size = Math.round(files.reduce((sum, file) => sum + file.size, 0) / 1024);
  const editable = limits?.editable ?? { max: false, blocked: false };
  const save = (): void => {
    const done = setLimits(services, { maxFileMb: Number(max.replace(',', '.')), blocked });
    if (!done.ok) { setProblem(app.say(done.refusal)); return; }
    close();
  };
  return (
    <Dialog
      title={t('documents.library.title')} onClose={close} testId="documents-library-dialog"
      footer={<><Button onClick={close}>{app.t('common.cancel')}</Button><Button variant="primary" onClick={save} data-testid="documents-library-save">{app.t('common.save')}</Button></>}
    >
      <p data-testid="documents-library-files">{library && library.state() !== 'unavailable' ? t('documents.library.files', { count: files.length, size }) : t('documents.library.none')}</p>
      {orphans > 0 ? <p class="muted" data-testid="documents-library-orphans">{t('documents.library.orphans', { count: orphans })}</p> : null}
      <Field id="documents-library-max" label={t('documents.library.max')} locked={!editable.max}>
        <NumberInput id="documents-library-max" value={max} onInput={setMax} readOnly={!editable.max} />
      </Field>
      <Field id="documents-library-blocked" label={t('documents.library.blocked')} locked={!editable.blocked}>
        <TextInput id="documents-library-blocked" value={blocked} onInput={setBlocked} readOnly={!editable.blocked} multiline />
      </Field>
      {problem ? <p class="field__error" role="alert">{problem}</p> : null}
      <p class="muted">{t('documents.library.note')}</p>
    </Dialog>
  );
}

export function DocumentDialogs(): JSX.Element | null {
  const [state, setState] = useState(documentDialogs.get());
  useEffect(() => documentDialogs.subscribe(() => setState(documentDialogs.get())), []);
  if (state.link) return <LinkDialog target={state.link} />;
  if (state.library) return <LibraryDialog />;
  return null;
}
