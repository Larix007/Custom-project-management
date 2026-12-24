// The activity log (F-APP-25, R-APP-40): the journal of the
// operations and of the errors kept on this device, the last lines first in
// sight, filtered by level and by text, exported as a file, emptied on
// demand; how many lines are kept is a setting.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LOG_NAME } from '../../../application/maintenance';
import { LOG_LEVELS, type LogLevel } from '../../../domain/maintenance';
import { DEFAULT_LOG_LINES } from '../../../domain/model/preferences';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { copyText } from '../../kit/notify';
import { useApp } from '../../shell/app-context';
import { upkeepOf } from '../../shell/upkeep';
import { panelOf } from './panel-state';
import { tailTexts } from './texts';

export function LogDialog(): JSX.Element {
  const app = useApp();
  const { t, env, ws, notifier } = app;
  const upkeep = upkeepOf(app);
  const { log } = upkeep;
  const state = panelOf(app);
  const [level, setLevel] = useState<LogLevel | ''>('');
  const [text, setText] = useState('');
  const [, redraw] = useState(0);
  useEffect(() => log.subscribe(() => redraw((count) => count + 1)), [log]);

  const filter = { levels: level === '' ? undefined : [level], text };
  const filtered = level !== '' || text.trim().length > 0;
  const total = log.entries().length;
  const entries = log.entries(filter);
  // Unfiltered, the window is the one of the Tracker: a header, the last lines, where the log is.
  const tail = log.tail(tailTexts(t));
  const kept = Math.max(50, ws.settings.getNumber(upkeep.keys.logLines, DEFAULT_LOG_LINES));
  const close = (): void => state.set(null);

  return (
    <Dialog
      title={t('maintenance.log.title')} onClose={close} wide testId="log-dialog"
      footer={(
        <>
          <Button icon="copy" variant="ghost" onClick={() => void copyText(filtered ? log.exportText(filter) : tail)}>{t('kit.copyText')}</Button>
          <Button
            icon="download" data-testid="log-export"
            onClick={() => {
              env.files.saveText(LOG_NAME, log.exportText(filter), 'text/plain');
              notifier.note(t('maintenance.copy.saved', { file: LOG_NAME }));
            }}
          >{t('maintenance.log.export')}</Button>
          <Button
            variant="danger" data-testid="log-clear"
            onClick={() => {
              log.clear();
              notifier.note(t('maintenance.log.cleared'));
            }}
          >{t('maintenance.log.clear')}</Button>
          <Button onClick={close} data-autofocus data-testid="log-close">{t('kit.close')}</Button>
        </>
      )}
    >
      <div class="upkeep__filters">
        <label class="upkeep__filter">
          <span>{t('maintenance.log.level')}</span>
          <select class="input" value={level} data-testid="log-level" onChange={(event) => setLevel(event.currentTarget.value as LogLevel | '')}>
            <option value="">{t('maintenance.log.all')}</option>
            {LOG_LEVELS.map((one) => <option key={one} value={one}>{one}</option>)}
          </select>
        </label>
        <label class="upkeep__filter upkeep__filter--grow">
          <span>{t('maintenance.log.filter')}</span>
          <input class="input" type="search" value={text} data-testid="log-filter" onInput={(event) => setText(event.currentTarget.value)} />
        </label>
        <span class="muted" data-testid="log-count" data-shown={entries.length} data-total={total}>{t('maintenance.log.count', { shown: entries.length, total })}</span>
      </div>
      {filtered ? (
        <ol class="upkeep__lines" data-testid="log-lines">
          {entries.length === 0 ? <li class="muted">{t('maintenance.log.empty')}</li> : null}
          {entries.slice(-500).map((entry, index) => (
            <li key={`${entry.at}.${index}`} class={`upkeep__line upkeep__line--${entry.level.toLowerCase()}`} data-level={entry.level}>
              <time>{entry.at.replace('T', ' ').slice(0, 19)}</time><b>{entry.level}</b><span>{entry.source ? `[${entry.source}] ` : ''}{entry.message}</span>
            </li>
          ))}
        </ol>
      ) : (
        <pre class="upkeep__report" data-testid="log-tail" tabIndex={0}>{tail}</pre>
      )}
      <p class="muted" data-testid="log-retention">{t('maintenance.log.retention', { count: kept })}</p>
    </Dialog>
  );
}
