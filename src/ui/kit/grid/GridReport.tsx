// What the last gesture did, said by the grid itself: the cells written and
// each reason of refusal once with the number of cells it concerns
// (R-SMX-60, without its cap). Stays until dismissed or the next gesture.
import type { JSX } from 'preact';
import { Button } from '../Button';
import { useT } from '../context';
import { Icon } from '../icons';
import { reportLines, type EditReport } from './report';

export function GridReport({ report, onClose }: { report: EditReport; onClose(): void }): JSX.Element {
  const t = useT();
  const lines = reportLines(report, t);
  const refused = report.refused > 0;
  return (
    <div class={`grid__report${refused ? ' grid__report--warning' : ''}`} role={refused ? 'alert' : 'status'} data-testid="grid-report" data-grid-ignore="">
      <Icon name={refused ? 'warning' : 'info'} size="sm" />
      <ul class="grid__report-lines">
        {lines.map((line, index) => <li key={index}>{line}</li>)}
      </ul>
      <Button size="sm" variant="ghost" icon="close" title={t('kit.close')} aria-label={t('kit.close')} onClick={onClose} />
    </div>
  );
}
