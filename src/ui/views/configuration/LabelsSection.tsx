// The names of the workspace (architecture § 8 bis A): any entity, field,
// view or list is renamed here; the name the pack delivers stays known and
// comes back in one click. One gesture per name, undoable.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { LABEL_MAX, labelCatalogue, renameLabel, type LabelEntry } from '../../../domain/config/labels';
import { filterByText } from '../../../domain/records';
import { IconButton } from '../../kit/Button';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';

const KIND_TEXTS: Record<LabelEntry['kind'], string> = {
  entity: 'config.labelEntity', entityPlural: 'config.labelPlural', field: 'config.labelField', view: 'config.labelView', list: 'config.labelList',
};

export function LabelsSection(): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const version = useDataVersion();
  const [filter, setFilter] = useState('');
  const delivered = ws.config.delivered();
  const effective = ws.config.pack();
  const entries = useMemo(() => labelCatalogue(delivered, effective), [version]);
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on;
  const ownerName = (entry: LabelEntry): string => effective.entities.find((entity) => entity.key === entry.owner)?.label ?? '';
  const shown = filterByText(entries, filter, (entry) => [entry.current, entry.delivered, ownerName(entry)]);
  const rename = (entry: LabelEntry, text: string): void => {
    if (text.trim() === entry.current) return;
    const result = ws.config.updateOverrides(
      (draft) => renameLabel(draft, delivered, effective, entry.id, text),
      { label: t('gesture.rename', { from: entry.current, to: text.trim() || entry.delivered }) },
    );
    if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  return (
    <div class="config__split" data-testid="config-labels">
      <div class="config__pick">
        <SearchInput value={filter} onInput={setFilter} label={t('config.labelSearch')} placeholder={t('config.labelSearch')} />
        <span class="muted" data-testid="labels-changed">{t('config.labelsChanged', { count: entries.filter((entry) => entry.changed).length })}</span>
      </div>
      <table class="table" data-testid="labels">
        <thead>
          <tr>
            <th scope="col">{t('config.labelWhat')}</th>
            <th scope="col">{t('config.labelDelivered')}</th>
            <th scope="col">{t('config.labelCurrent')}</th>
            <th scope="col"><span class="sr-only">{t('records.actions')}</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 ? <tr><td colSpan={4} class="muted">{t('kit.noMatch')}</td></tr> : null}
          {shown.map((entry) => (
            <tr key={`${entry.id}/${entry.current}`} data-testid="label-row" data-label={entry.id} data-changed={entry.changed ? 'true' : 'false'}>
              <td class="muted">{t(KIND_TEXTS[entry.kind])}{entry.kind === 'field' ? ` — ${ownerName(entry)}` : ''}</td>
              <th scope="row">{entry.delivered || '—'}</th>
              <td>
                <input
                  type="text" class="input input--sm" defaultValue={entry.current} maxLength={LABEL_MAX} disabled={locked}
                  aria-label={t('config.labelOf', { value: entry.delivered || entry.current })} data-testid="label-input"
                  onChange={(event) => rename(entry, event.currentTarget.value)}
                />
              </td>
              <td class="layout-editor__moves">
                <IconButton
                  size="sm" icon="restore" label={t('config.labelRestore', { name: entry.delivered })} data-testid="label-restore"
                  disabled={locked || !entry.changed || entry.delivered.length === 0} onClick={() => rename(entry, '')}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
