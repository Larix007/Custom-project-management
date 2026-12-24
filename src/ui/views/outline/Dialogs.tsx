// The dialogs of the breakdown, drawn above every page: the options (the
// scheme of the WBS codes with a live preview, what the parents roll up,
// which tiers are shown) and the mass change of the selected rows. Both end
// in one use case, hence one history entry.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { writeOutlineCells } from '../../../application/outline/cells';
import { outlineModel, outlineOptions } from '../../../application/outline/context';
import { updateOutlineOptions } from '../../../application/outline/settings';
import { NUMBER_STYLES, type NumberStyle, type OutlineOptions, type RollUpOptions } from '../../../domain/outline/options';
import { CODE_COLUMN } from '../../../domain/outline/rows';
import { wbsCode } from '../../../domain/outline/wbs';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { TextInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { Toggle } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import { outlineColumns, outlineRows } from './columns';
import { outlineUi, servicesOf, useOutlineUi } from './state';

const LEVELS = 4;
const PREVIEW: readonly (readonly number[])[] = [[0], [0, 0], [0, 1], [0, 1, 0], [1], [1, 0, 0, 0]];

export function OutlineDialogs(): JSX.Element | null {
  const state = useOutlineUi();
  if (state.options) return <OptionsDialog />;
  if (state.bulk) return <BulkDialog projectId={state.bulk.projectId} keys={state.bulk.keys} />;
  return null;
}

function OptionsDialog(): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  const services = servicesOf(app);
  const current = outlineOptions(services);
  const [draft, setDraft] = useState<OutlineOptions | undefined>(current);
  const [problem, setProblem] = useState('');
  const close = (): void => outlineUi.set({ options: false });
  if (!current || !draft) return null;
  const readOnly = app.ws.store.readOnly();
  const wbs = draft.wbs;
  const styleAt = (level: number): NumberStyle => wbs.styles[Math.min(level, wbs.styles.length - 1)] ?? 'decimal';
  const setStyle = (level: number, style: NumberStyle): void => {
    const styles = Array.from({ length: LEVELS }, (_unused, index) => (index === level ? style : styleAt(index)));
    setDraft({ ...draft, wbs: { ...wbs, styles } });
  };
  const setWbs = (patch: Partial<OutlineOptions['wbs']>): void => setDraft({ ...draft, wbs: { ...wbs, ...patch } });
  const setRoll = (patch: Partial<RollUpOptions>): void => setDraft({ ...draft, rollUp: { ...draft.rollUp, ...patch } });
  const styles = NUMBER_STYLES.map((style) => ({ value: style, label: t(`outline.style.${style}`) }));
  const groupLabel = draft.group ? app.ws.store.entityDef(draft.group.entity)?.labelPlural ?? '' : '';
  const levels = app.ws.config.pack().levels;
  const save = (): void => {
    const saved = updateOutlineOptions(services, {
      wbs: draft.wbs, rollUp: draft.rollUp, lines: draft.lines, showEmptyGroups: draft.group?.showEmpty, numberTiers: draft.numberTiers,
    }, t('outline.options.gesture'));
    if (!saved.ok) return setProblem(app.say(saved.refusal));
    close();
  };
  return (
    <Dialog
      title={t('outline.options')} onClose={close} wide testId="outline-options-dialog"
      footer={(
        <>
          <Button variant="secondary" onClick={close}>{t('kit.cancel')}</Button>
          <Button variant="primary" data-autofocus disabled={readOnly.on ? t('readOnly.banner', { reason: readOnly.reason ?? '' }) : false} onClick={save} data-testid="outline-options-save">{t('common.save')}</Button>
        </>
      )}
    >
      <div class="outline-options">
        <fieldset>
          <legend>{t('outline.options.codes')}</legend>
          <div class="outline-options__row">
            {Array.from({ length: LEVELS }, (_unused, level) => (
              <Field key={level} id={`outline-style-${level}`} label={t('outline.options.level', { level: level + 1 })}>
                <Select id={`outline-style-${level}`} label={t('outline.options.level', { level: level + 1 })} choices={styles} value={styleAt(level)} onChange={(value) => setStyle(level, (value ?? 'decimal') as NumberStyle)} />
              </Field>
            ))}
          </div>
          <div class="outline-options__row">
            <Field id="outline-separator" label={t('outline.options.separator')}>
              <TextInput id="outline-separator" value={wbs.separator} onInput={(separator) => setWbs({ separator })} />
            </Field>
            <Field id="outline-prefix" label={t('outline.options.prefix')} help={t('outline.options.prefixHelp')}>
              <TextInput id="outline-prefix" value={wbs.prefix} onInput={(prefix) => setWbs({ prefix })} />
            </Field>
            <Field id="outline-pad" label={t('outline.options.pad')}>
              <TextInput id="outline-pad" value={String(wbs.pad)} onInput={(text) => setWbs({ pad: Number(text.trim()) || 0 })} />
            </Field>
            <Field id="outline-start" label={t('outline.options.start')}>
              <Select id="outline-start" label={t('outline.options.start')} choices={[{ value: '1', label: '1' }, { value: '0', label: '0' }]} value={String(wbs.start)} onChange={(value) => setWbs({ start: value === '0' ? 0 : 1 })} />
            </Field>
          </div>
          <p class="outline-options__preview" data-testid="outline-preview">
            {t('outline.options.preview')} {PREVIEW.map((path) => wbsCode(path, wbs, 'PROJ')).join('   ')}
          </p>
        </fieldset>
        <fieldset>
          <legend>{t('outline.options.rollUp')}</legend>
          <Toggle checked={draft.rollUp.dates} label={t('outline.options.rollDates')} onChange={(dates) => setRoll({ dates })} />
          {draft.fields.effort ? <Toggle checked={draft.rollUp.effort} label={t('outline.options.rollEffort')} onChange={(effort) => setRoll({ effort })} /> : null}
          <Field id="outline-progress" label={t('outline.options.rollProgress')}>
            <Select
              id="outline-progress" label={t('outline.options.rollProgress')} value={draft.rollUp.progress}
              choices={(['effort', 'count', 'none'] as const).filter((mode) => mode !== 'effort' || draft.fields.effort).map((mode) => ({ value: mode, label: t(`outline.options.progress.${mode}`) }))}
              onChange={(value) => setRoll({ progress: (value ?? 'count') as RollUpOptions['progress'] })}
            />
          </Field>
          <Toggle checked={draft.rollUp.parents === 'computed'} label={t('outline.options.parents')} onChange={(computed) => setRoll({ parents: computed ? 'computed' : 'own' })} />
        </fieldset>
        {draft.group || levels.length > 1 ? (
          <fieldset>
            <legend>{t('outline.options.tiers')}</legend>
            {levels.length > 1 ? <Toggle checked={draft.lines} label={t('outline.options.lines', { lines: levels.slice(1).map((level) => level.labelPlural).join(', ') })} onChange={(lines) => setDraft({ ...draft, lines })} /> : null}
            {draft.group ? <Toggle checked={draft.group.showEmpty} label={t('outline.options.emptyGroups', { groups: groupLabel })} onChange={(showEmpty) => setDraft({ ...draft, group: { ...draft.group!, showEmpty } })} /> : null}
            <Toggle
              id="outline-number-tiers" checked={draft.numberTiers} onChange={(numberTiers) => setDraft({ ...draft, numberTiers })}
              label={t('outline.options.numberTiers', { groups: [draft.group ? groupLabel : '', ...(draft.lines ? levels.slice(1).map((level) => level.labelPlural) : [])].filter((part) => part !== '').join(', ') })}
            />
          </fieldset>
        ) : null}
        {problem ? <p class="field__error" role="alert" data-testid="outline-options-problem">{problem}</p> : null}
      </div>
    </Dialog>
  );
}

function BulkDialog({ projectId, keys }: { projectId: string; keys: string[] }): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  const version = useDataVersion();
  const services = servicesOf(app);
  const [columnId, setColumnId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const close = (): void => outlineUi.set({ bulk: null });
  const built = useMemo(() => {
    const model = outlineModel(services, projectId, undefined, outlineUi.numbering(projectId));
    if (!model) return null;
    const rows = outlineRows(model, model.outline.nodes.filter((node) => keys.includes(node.key)), () => true);
    const { columns } = outlineColumns(app, model, undefined, { isFolded: () => false, toggle: () => undefined, draggable: false });
    // The columns at least one selected row can change.
    const offered = columns.filter((column) => column.id !== CODE_COLUMN && rows.some((row) => (typeof column.editable === 'function' ? column.editable(row) : column.editable) === true));
    return { model, rows, offered };
  }, [projectId, keys, version]);
  if (!built) return null;
  const column = built.offered.find((candidate) => candidate.id === columnId);
  const first = built.rows[0];
  const choices = column?.choices && first ? column.choices(first) : undefined;
  const apply = (): void => {
    if (!column) return setProblem(t('outline.bulk.choose'));
    // The same reading rule as a cell of the grid: what is typed is read row by row.
    const cells: { key: string; value: unknown }[] = [];
    for (const row of built.rows) {
      const read = column.parse ? column.parse(text, row) : { ok: true as const, value: text };
      if (!read.ok) return setProblem(read.problem);
      cells.push({ key: row.node.key, value: read.value });
    }
    const itemDef = app.ws.store.entityDef(built.model.ctx.options.item.entity)!;
    const gesture = { label: t('outline.gesture.bulk', { label: itemDef.labelPlural, column: column.title }) };
    // Rows of one column may read differently (a sub-item has its own list of statuses): each value is written as read.
    const done = writeOutlineCells(services, projectId, cells.map((cell) => ({ key: cell.key, column: column.id, value: cell.value })), gesture);
    if (!done.ok) return setProblem(app.say(done.refusal));
    const { written, refusals } = done.value;
    if (refusals.length > 0) {
      const lines = refusals.slice(0, 8).map((refused) => `- ${built.model.outline.byKey.get(refused.key)?.title ?? refused.key} : ${app.say(refused.refusal)}`);
      void app.notifier.inform([t('outline.bulk.partly', { done: written, total: cells.length }), ...lines].join('\n'), { level: 'warning' });
    } else app.notifier.note(t('outline.bulk.done', { count: written }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    close();
  };
  return (
    <Dialog
      title={t('outline.bulk.title', { count: built.rows.length })} onClose={close} testId="outline-bulk-dialog"
      footer={(
        <>
          <Button variant="secondary" onClick={close}>{t('kit.cancel')}</Button>
          <Button variant="primary" data-autofocus onClick={apply} data-testid="outline-bulk-apply">{t('outline.bulk.apply')}</Button>
        </>
      )}
    >
      <div class="outline-options">
        <Field id="outline-bulk-column" label={t('outline.bulk.column')} required>
          <Select id="outline-bulk-column" label={t('outline.bulk.column')} choices={built.offered.map((candidate) => ({ value: candidate.id, label: candidate.title }))} value={columnId} onChange={(value) => { setColumnId(value); setText(''); setProblem(''); }} />
        </Field>
        {column ? (
          <Field id="outline-bulk-value" label={t('outline.bulk.value')} help={t('outline.bulk.help')}>
            {choices && choices.length > 0
              ? <Select id="outline-bulk-value" label={t('outline.bulk.value')} choices={choices.map((choice) => ({ ...choice, value: choice.label }))} value={text === '' ? null : text} onChange={(value) => setText(value ?? '')} clearable />
              : <TextInput id="outline-bulk-value" value={text} onInput={setText} onKeyDown={(event) => { if (event.key === 'Enter') apply(); }} />}
          </Field>
        ) : null}
        {problem ? <p class="field__error" role="alert" data-testid="outline-bulk-problem">{problem}</p> : null}
      </div>
    </Dialog>
  );
}
