// The names of the workspace (architecture § 8 bis A): any entity, field,
// view or list is renamed here; the name the pack delivers stays known and
// comes back in one click. The names are a table like another (§ 8 bis B):
// typed, pasted from a sheet, filled, sorted, filtered, exported. One gesture
// (a name, a block of names) is one history entry, undoable.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { LABEL_MAX, labelCatalogue, renameLabel, type LabelEntry } from '../../../domain/config/labels';
import { filterByText } from '../../../domain/records';
import { IconButton } from '../../kit/Button';
import { DataGrid, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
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
  /** The names of one gesture, written together: one history entry; a name refused leaves the others written. */
  const rename = (changes: readonly { entry: LabelEntry; text: string }[]): CellRefusal[] => {
    const wanted = changes.filter(({ entry, text }) => text.trim() !== entry.current);
    const refusals: CellRefusal[] = [];
    if (wanted.length === 0) return refusals;
    const first = wanted[0]!;
    const label = wanted.length === 1 ? t('gesture.rename', { from: first.entry.current, to: first.text.trim() || first.entry.delivered }) : t('config.labelsGesture', { count: wanted.length });
    const result = ws.config.updateOverrides((draft) => {
      let last = null;
      for (const { entry, text } of wanted) {
        const problem = renameLabel(draft, delivered, effective, entry.id, text);
        if (problem) { refusals.push({ rowId: entry.id, columnId: 'current', reason: app.say(problem) }); last = problem; }
      }
      // Nothing could be renamed: nothing is written.
      return refusals.length === wanted.length ? last : null;
    }, { label });
    if (!result.ok && refusals.length === 0) refusals.push({ rowId: first.entry.id, columnId: 'current', reason: app.say(result.refusal) });
    return refusals;
  };
  const edit = (batch: EditBatch<LabelEntry>): EditAnswer => ({ refusals: rename(batch.edits.map((cell) => ({ entry: cell.row, text: String(cell.value ?? '') }))) });
  const restore = (entry: LabelEntry): void => {
    for (const refusal of rename([{ entry, text: '' }])) notifier.note(refusal.reason, { level: 'warning' });
  };
  const columns: GridColumn<LabelEntry>[] = [
    { id: 'what', title: t('config.labelWhat'), kind: 'text', width: 240, value: (entry) => `${t(KIND_TEXTS[entry.kind])}${entry.kind === 'field' ? ` — ${ownerName(entry)}` : ''}` },
    { id: 'delivered', title: t('config.labelDelivered'), kind: 'text', width: 260, value: (entry) => entry.delivered },
    {
      id: 'current', title: t('config.labelCurrent'), kind: 'text', width: 280, value: (entry) => entry.current, series: false,
      editable: () => (locked ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : true),
      // An emptied name is the delivered one again.
      parse: (typed) => (typed.trim().length > LABEL_MAX ? { ok: false, problem: app.say({ code: 'LABEL_LONG', message: '', params: { max: LABEL_MAX } }) } : { ok: true, value: typed.trim() }),
    },
  ];
  return (
    <div class="config__split" data-testid="config-labels">
      <div class="config__pick">
        <SearchInput value={filter} onInput={setFilter} label={t('config.labelSearch')} placeholder={t('config.labelSearch')} />
        <span class="muted" data-testid="labels-changed">{t('config.labelsChanged', { count: entries.filter((entry) => entry.changed).length })}</span>
      </div>
      <DataGrid<LabelEntry>
        testId="labels" label={t('config.labelCurrent')} columns={columns} rows={shown} rowId={(entry) => entry.id} selectable={false}
        embedded={{ maxRows: 18, status: true }} stateKey="config.labels" onEdit={locked ? undefined : edit} emptyText={t('kit.noMatch')}
        rowAttributes={(entry) => ({ 'data-testid': 'label-row', 'data-label': entry.id, 'data-changed': entry.changed ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={44}
        rowActions={(entry) => (
          <IconButton
            size="sm" icon="restore" label={t('config.labelRestore', { name: entry.delivered })} data-testid="label-restore"
            disabled={locked || !entry.changed || entry.delivered.length === 0} onClick={() => restore(entry)}
          />
        )}
      />
    </div>
  );
}
