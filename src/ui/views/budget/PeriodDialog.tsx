// The periods of the actuals (R-BUD-21..23): which month is closed through,
// Close Month and Reopen Month with their questions.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { closeMonth, periodQuestion, periodStatus, reopenMonth } from '../../../application/budget/periods';
import { monthText } from '../../../application/budget/context';
import { monthKeysBetween } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export function PeriodDialog({ onClose }: { onClose(): void }): JSX.Element | null {
  const app = useApp();
  const [, refresh] = useState(0);
  const services = servicesOf(app);
  const status = periodStatus(services);
  if (!status) return null;
  const act = async (kind: 'close' | 'reopen'): Promise<void> => {
    const month = kind === 'close' ? status.toClose : status.toReopen;
    // Nothing to close or reopen: the use case says why.
    if (month && !(await app.notifier.confirm(periodQuestion(services, kind, month), { title: app.t(`budget.period.${kind}`) }))) return;
    const done = kind === 'close' ? closeMonth(services, app.t('budget.period.how.close')) : reopenMonth(services);
    if (done.ok) app.notifier.note(done.text, { action: { label: app.t('shell.undo'), run: () => void app.run('core.undo') } });
    else void app.notifier.inform(done.refusal.message, { level: 'warning', title: app.t(`budget.period.${kind}`) });
    refresh((n) => n + 1);
  };
  const open = monthKeysBetween(status.toClose ?? status.current, status.current).map((month) => monthText(app.ws, month)).join(', ');
  return (
    <Dialog title={app.t('budget.period.title')} onClose={onClose} testId="budget-periods" footer={<Button variant="primary" onClick={onClose}><span data-autofocus>{app.t('kit.close')}</span></Button>}>
      <div class="stack">
        <p data-testid="budget-periods-closed">{status.text}</p>
        <p class="muted">{app.t('budget.period.open', { months: open })}</p>
        <div class="row">
          <Button onClick={() => void act('close')} data-testid="budget-periods-close">{app.t('budget.period.close')}</Button>
          <Button onClick={() => void act('reopen')} data-testid="budget-periods-reopen">{app.t('budget.period.reopen')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
