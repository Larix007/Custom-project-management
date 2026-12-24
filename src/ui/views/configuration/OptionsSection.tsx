// The options of the features of the pack (architecture § 8 bis A): every
// boolean, number and text a feature reads — thresholds, levels and formats
// of a report, planning options… — is changed here and comes back to the
// delivered value in one click. One gesture per value, undoable. Generic: the
// section lists what the pack holds, it names no option.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { optionEntries, optionFeatures, readOption, resetOption, setOption, type OptionEntry } from '../../../domain/config/options';
import { filterByText } from '../../../domain/records';
import { IconButton } from '../../kit/Button';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';

const SHOWN_MAX = 200;

export function OptionsSection({ item, onItem }: { item?: string; onItem(item: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const version = useDataVersion();
  const [filter, setFilter] = useState('');
  const delivered = ws.config.delivered().features;
  const effective = ws.config.pack().features;
  const features = useMemo(() => optionFeatures(effective), [version]);
  const feature = item !== undefined && features.includes(item) ? item : features[0] ?? '';
  const entries = useMemo(() => optionEntries(delivered, effective, feature), [version, feature]);
  const matching = filterByText(entries, filter, (entry) => [entry.name, String(entry.value)]);
  const shown = matching.slice(0, SHOWN_MAX);
  const locked = ws.store.readOnly().on;
  const write = (entry: OptionEntry, typed: string | boolean): void => {
    const value = readOption(entry.kind, typed);
    if (value === undefined) { notifier.note(t('config.optionBad', { name: entry.name }), { level: 'warning' }); return; }
    if (value === entry.value) return;
    const result = ws.config.updateOverrides((draft) => setOption(draft, delivered, effective, entry.path, value), { label: t('config.optionGesture', { name: entry.name }) });
    if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const restore = (entry: OptionEntry): void => {
    const result = ws.config.updateOverrides((draft) => resetOption(draft, delivered, effective, entry.path), { label: t('config.optionGesture', { name: entry.name }) });
    if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  return (
    <div class="config__split" data-testid="config-options">
      <div class="config__pick">
        <label class="field__label" for="option-feature">{t('config.optionFeature')}</label>
        <select id="option-feature" class="input input--sm" value={feature} onChange={(event) => onItem(event.currentTarget.value)} data-testid="option-feature">
          {features.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <SearchInput value={filter} onInput={setFilter} label={t('config.optionSearch')} placeholder={t('config.optionSearch')} />
        <span class="muted" data-testid="options-changed">{t('config.optionsChanged', { count: entries.filter((entry) => entry.changed).length })}</span>
      </div>
      <table class="table" data-testid="options">
        <thead>
          <tr>
            <th scope="col">{t('config.optionName')}</th>
            <th scope="col">{t('config.labelDelivered')}</th>
            <th scope="col">{t('config.labelCurrent')}</th>
            <th scope="col"><span class="sr-only">{t('records.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 ? <tr><td colSpan={4} class="muted">{t('kit.noMatch')}</td></tr> : null}
          {shown.map((entry) => (
            <tr key={`${entry.path.join('/')}/${String(entry.value)}`} data-testid="option-row" data-option={entry.path.join('.')} data-changed={entry.changed ? 'true' : 'false'}>
              <th scope="row">{entry.name}</th>
              <td class="muted">{entry.delivered === undefined ? '—' : String(entry.delivered)}</td>
              <td>
                {entry.kind === 'bool'
                  ? <input type="checkbox" checked={entry.value === true} disabled={locked} aria-label={entry.name} data-testid="option-input" onChange={(event) => write(entry, event.currentTarget.checked)} />
                  : (
                    <input
                      type="text" inputMode={entry.kind === 'number' ? 'decimal' : undefined} class="input input--sm" defaultValue={String(entry.value)} disabled={locked}
                      aria-label={entry.name} data-testid="option-input" onChange={(event) => write(entry, event.currentTarget.value)}
                    />
                  )}
              </td>
              <td class="layout-editor__moves">
                <IconButton size="sm" icon="restore" label={t('config.optionRestore', { name: entry.name })} data-testid="option-restore" disabled={locked || !entry.changed || entry.delivered === undefined} onClick={() => restore(entry)} />
              </td>
            </tr>
          ))}
          {matching.length > shown.length ? <tr><td colSpan={4} class="muted">{t('config.optionsMore', { count: matching.length - shown.length })}</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}
