// The options of the features of the pack (architecture § 8 bis A): every
// boolean, number and text a feature reads — thresholds, levels and formats
// of a report, planning options… — is changed here and comes back to the
// delivered value in one click. The options are a table like another
// (§ 8 bis B): typed, pasted, filled, sorted, filtered, exported; one gesture
// (a value, a block of values) is one history entry, undoable. Generic: the
// section lists what the pack holds, it names no option.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { optionValueProblem, type OptionEditContext } from '../../../domain/config/option-edit';
import { declaredSpec, specOf, withOptionDefaults, type OptionSpec, type OptionWorld } from '../../../domain/config/option-schema';
import { optionEntries, optionFeatures, optionRows, readOption, resetOption, setOptions, type OptionEntry, type OptionPath } from '../../../domain/config/options';
import { filterByText } from '../../../domain/records';
import { IconButton } from '../../kit/Button';
import { DataGrid, readCheck, type CellRefusal, type EditAnswer, type EditBatch, type GridColumn } from '../../kit/grid';
import { SearchInput } from '../../kit/inputs';
import { useApp, useDataVersion } from '../../shell/app-context';
import { OptionTools } from './OptionTools';

const idOf = (entry: OptionEntry): string => entry.path.join('.');
const shownValue = (value: unknown, yes: string, no: string): string => (value === undefined ? '' : typeof value === 'boolean' ? (value ? yes : no) : String(value));

export function OptionsSection({ item, onItem }: { item?: string; onItem(item: string): void }): JSX.Element {
  const app = useApp();
  const { t, ws, notifier } = app;
  const version = useDataVersion();
  const [filter, setFilter] = useState('');
  const [wiring, setWiring] = useState(false);
  const features = useMemo(() => optionFeatures(ws.config.pack().features), [version]);
  const feature = item !== undefined && features.includes(item) ? item : features[0] ?? '';
  // § 8 bis D: what the feature declares of its options (types, bounds, choices, names and help in both languages);
  // the engine defaults a pack leaves out are offered like the values it writes.
  const declared = app.plugins.optionSchemas.get(feature);
  const delivered = useMemo(() => ({ ...ws.config.delivered().features, [feature]: withOptionDefaults(ws.config.delivered().features[feature], declared) }), [version, feature]);
  const effective = useMemo(() => ({ ...ws.config.pack().features, [feature]: withOptionDefaults(ws.config.pack().features[feature], declared) }), [version, feature]);
  const pack = ws.config.pack();
  const world: OptionWorld = useMemo(() => ({ entities: pack.entities.map((def) => def.key), lists: pack.lists.map((list) => list.id), settings: pack.settings.map((setting) => setting.key), views: pack.views.map((view) => view.id) }), [version]);
  const specAt = (path: OptionPath, value: unknown): OptionSpec => specOf(declared?.specs, path.slice(1), value);
  /** The name of an option: what its feature declares, in the language of the user, else its path. */
  const labelOf = (path: OptionPath, fallback: string): string => {
    const spec = declaredSpec(declared?.specs, path.slice(1));
    const place = path.slice(1).filter((step) => typeof step === 'number').map((step) => Number(step) + 1).join('.');
    return spec ? `${spec.label[app.locale]}${place ? ` (${place})` : ''}` : fallback;
  };
  const context: OptionEditContext = { delivered, effective, declared, world, name: (path) => labelOf(path, path.slice(1).join(' › ')) };
  const all = useMemo(() => optionEntries(delivered, effective, feature), [version, feature]);
  const isWiring = (entry: OptionEntry): boolean => specAt(entry.path, entry.value).advanced === true;
  const hidden = all.filter(isWiring).length;
  const entries = wiring ? all : all.filter((entry) => !isWiring(entry));
  const rows = useMemo(() => optionRows(delivered, effective, feature), [version, feature]);
  const helpOf = (entry: OptionEntry): string => {
    const spec = specAt(entry.path, entry.value);
    const range = spec.type === 'number' && (spec.min !== undefined || spec.max !== undefined) ? `${spec.min ?? '…'} – ${spec.max ?? '…'}` : spec.type === 'choice' ? (spec.choices ?? []).map((choice) => choice.label?.[app.locale] ?? choice.value).join(', ') : '';
    return [spec.help?.[app.locale] ?? '', range].filter((part) => part !== '').join(' — ');
  };
  const matching = filterByText(entries, filter, (entry) => [entry.name, labelOf(entry.path, entry.name), String(entry.value)]);
  const readOnly = ws.store.readOnly();
  const locked = readOnly.on;
  /** The values of one gesture, written together: one history entry; a value refused leaves the others written. */
  const write = (changes: readonly { entry: OptionEntry; value: boolean | number | string }[]): CellRefusal[] => {
    const wanted = changes.filter(({ entry, value }) => value !== entry.value);
    const refusals: CellRefusal[] = [];
    if (wanted.length === 0) return refusals;
    const first = wanted[0]!;
    const label = wanted.length === 1 ? t('config.optionGesture', { name: first.entry.name }) : t('config.optionsGesture', { count: wanted.length });
    const result = ws.config.updateOverrides((draft) => {
      const answers = setOptions(draft, delivered, effective, wanted.map(({ entry, value }) => ({ path: entry.path, value })));
      answers.forEach((problem, at) => { if (problem) refusals.push({ rowId: idOf(wanted[at]!.entry), columnId: 'current', reason: app.say(problem) }); });
      // Nothing could be written: nothing is recorded.
      return refusals.length === wanted.length ? answers.find((problem) => problem !== null) ?? null : null;
    }, { label });
    if (!result.ok && refusals.length === 0) refusals.push({ rowId: idOf(first.entry), columnId: 'current', reason: app.say(result.refusal) });
    return refusals;
  };
  const edit = (batch: EditBatch<OptionEntry>): EditAnswer => ({ refusals: write(batch.edits.map((cell) => ({ entry: cell.row, value: cell.value as boolean | number | string }))) });
  const say = (refusals: readonly CellRefusal[]): void => { for (const refusal of refusals) notifier.note(refusal.reason, { level: 'warning' }); };
  const restore = (entry: OptionEntry): void => {
    const result = ws.config.updateOverrides((draft) => resetOption(draft, delivered, effective, entry.path), { label: t('config.optionGesture', { name: entry.name }) });
    if (!result.ok) notifier.note(app.say(result.refusal), { level: 'warning' });
  };
  const yes = t('kit.yes');
  const no = t('kit.no');
  const columns: GridColumn<OptionEntry>[] = [
    { id: 'name', title: t('config.optionName'), kind: 'text', width: 340, value: (entry) => labelOf(entry.path, entry.name) },
    { id: 'help', title: t('config.optionHelp'), kind: 'text', width: 320, value: helpOf },
    { id: 'delivered', title: t('config.labelDelivered'), kind: 'text', width: 200, value: (entry) => shownValue(entry.delivered, yes, no) },
    {
      id: 'current', title: t('config.labelCurrent'), kind: 'text', width: 220, series: false, value: (entry) => entry.value, text: (entry) => shownValue(entry.value, yes, no),
      editable: () => (locked ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : true),
      // The same reading for a value typed, pasted or filled: yes/no for a box, a number, a text.
      parse: (typed, entry) => {
        if (entry.kind === 'bool') return readCheck(typed, t);
        // A choice is typed by its value or by its name; every value is checked against what the feature declares.
        const spec = specAt(entry.path, entry.value);
        const named = spec.type === 'choice' ? spec.choices?.find((choice) => choice.label?.[app.locale].toLowerCase() === typed.trim().toLowerCase())?.value : undefined;
        const value = named ?? readOption(entry.kind, typed);
        if (value === undefined) return { ok: false, problem: t('config.optionBad', { name: entry.name }) };
        const refusal = optionValueProblem(context, entry.path, value);
        return refusal ? { ok: false, problem: app.say(refusal) } : { ok: true, value };
      },
      // A box is ticked in place: one click, one gesture.
      render: (entry, text) => (entry.kind !== 'bool' ? text : (
        <label class="grid__control" data-grid-ignore="">
          <input type="checkbox" checked={entry.value === true} disabled={locked} aria-label={entry.name} data-testid="option-input" onChange={(event) => say(write([{ entry, value: event.currentTarget.checked }]))} />
          {' '}{text}
        </label>
      )),
    },
  ];
  return (
    <div class="config__split" data-testid="config-options">
      <div class="config__pick">
        <label class="field__label" for="option-feature">{t('config.optionFeature')}</label>
        <select id="option-feature" class="input input--sm" value={feature} onChange={(event) => onItem(event.currentTarget.value)} data-testid="option-feature">
          {features.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <SearchInput value={filter} onInput={setFilter} label={t('config.optionSearch')} placeholder={t('config.optionSearch')} />
        <span class="muted" data-testid="options-changed">{t('config.optionsChanged', { count: all.filter((entry) => entry.changed).length })}</span>
        {hidden > 0 ? <label class="config__role"><input type="checkbox" checked={wiring} data-testid="options-wiring" onChange={(event) => setWiring(event.currentTarget.checked)} />{t('config.optionAdvanced', { count: hidden })}</label> : null}
      </div>
      <DataGrid<OptionEntry>
        key={feature} testId="options" label={t('config.optionName')} columns={columns} rows={matching} rowId={idOf} selectable={false}
        embedded={{ maxRows: 18, status: true }} stateKey="config.options" onEdit={locked ? undefined : edit} emptyText={t('kit.noMatch')}
        rowAttributes={(entry) => ({ 'data-testid': 'option-row', 'data-option': idOf(entry), 'data-changed': entry.changed ? 'true' : 'false' })}
        rowActionsShown="always" rowActionsWidth={44}
        rowActions={(entry) => (
          <IconButton size="sm" icon="restore" label={t('config.optionRestore', { name: entry.name })} data-testid="option-restore" disabled={locked || !entry.changed || entry.delivered === undefined} onClick={() => restore(entry)} />
        )}
      />
      <OptionTools feature={feature} rows={rows} context={context} label={labelOf} />
    </div>
  );
}
