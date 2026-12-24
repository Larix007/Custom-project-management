// "Postpone follow-up" (F-PLN-55, R-PLN-74): one date, typed or
// cleared. A date already past, or after the due date, asks its question
// first; the plan itself never moves.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { followUpWarnings, postponeFollowUp } from '../../../application/agenda/agenda';
import { warningText } from '../../../domain/agenda/wording';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DateInput } from '../../kit/inputs';
import { useApp } from '../../shell/app-context';
import { agendaUi, servicesOf, type PostponeRequest } from './state';

export function AgendaDialogs(): JSX.Element | null {
  const [, redraw] = useState(0);
  useEffect(() => agendaUi.subscribe(() => redraw((n) => n + 1)), []);
  const request = agendaUi.get().postpone;
  return request ? <PostponeDialog key={`${request.target.kind}:${request.target.id}`} request={request} /> : null;
}

function PostponeDialog({ request }: { request: PostponeRequest }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [text, setText] = useState(request.current ?? '');
  const [error, setError] = useState('');
  const close = (): void => agendaUi.set({ ...agendaUi.get(), postpone: undefined });
  const write = async (clear: boolean): Promise<void> => {
    const date = clear || text.trim() === '' ? null : parseDateEntry(text.trim());
    if (!clear && text.trim() !== '' && !date) { setError(t('agenda.postpone.invalid')); return; }
    const services = servicesOf(app);
    const warnings = followUpWarnings(services, request.target, date ?? null);
    if (!warnings.ok) { app.notifier.note(app.say(warnings.refusal), { level: 'warning' }); close(); return; }
    for (const warning of warnings.value) {
      const shown = { ...warning, date: app.formats().date(warning.date) as typeof warning.date };
      if (!(await app.notifier.confirm(warningText(shown, app.t), { title: t('agenda.postpone.title'), level: 'warning' }))) return;
    }
    const done = postponeFollowUp(services, request.target, date ?? null, t('agenda.gesture.postpone'));
    if (!done.ok) { app.notifier.note(app.say(done.refusal), { level: 'warning' }); return; }
    app.notifier.note(date ? t('agenda.postponed', { date: app.formats().date(date) }) : t('agenda.postponeCleared'));
    close();
  };
  return (
    <Dialog
      title={t('agenda.postpone.title')} onClose={close} testId="agenda-postpone"
      footer={(
        <>
          <Button variant="ghost" onClick={() => void write(true)} disabled={request.current === null} data-testid="agenda-postpone-clear">{t('agenda.postpone.clear')}</Button>
          <Button onClick={close}>{t('kit.cancel')}</Button>
          <Button variant="primary" onClick={() => void write(false)} data-testid="agenda-postpone-ok">{t('kit.ok')}</Button>
        </>
      )}
    >
      <p class="dialog__text">{request.label}</p>
      <Field id="agenda-postpone-date" label={t('agenda.postpone.caption')} error={error || undefined}>
        <DateInput id="agenda-postpone-date" value={text} onInput={(next) => { setText(next); setError(''); }} autoFocus invalid={error !== ''} />
      </Field>
    </Dialog>
  );
}
