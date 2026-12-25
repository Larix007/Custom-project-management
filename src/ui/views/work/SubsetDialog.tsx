// F-SCH-40: the subset value of several lines at once (the Substantiation
// Type of several PN Levels): one value among those offered, or none to
// clear it; one gesture, named as the pack words it (C-SCH-52). The lines
// deleted meanwhile are named; nothing else changes.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { contextOf } from '../../../application/work/context';
import { massSubset, subsetChoices } from '../../../application/work/mass';
import { subsetOutcomeText } from '../../../domain/work/subset-text';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { Select } from '../../kit/Select';
import { useApp } from '../../shell/app-context';

export function SubsetDialog({ ids, onClose }: { ids: readonly string[]; onClose(): void }): JSX.Element | null {
  const app = useApp();
  const { t } = app;
  const ctx = contextOf(app.ws);
  const [value, setValue] = useState<string | null>(null);
  const field = ctx?.options.templates?.subsetField;
  const level = ctx && ctx.levels.length > 1 ? ctx.levels[ctx.levels.length - 1] : undefined;
  if (!ctx || !field || !level) return null;
  const label = app.ws.store.entityDef(level.entity)?.fields.find((candidate) => candidate.key === field)?.label ?? field;
  const list = ctx.options.templates?.subsetList ?? '';
  const choices = [{ value: '', label: t('work.subset.none') }, ...subsetChoices(app.ws).map((choice) => ({ value: choice, label: app.ws.lists.label(list, choice) ?? choice }))];
  const apply = (): void => {
    const done = massSubset(app.ws, { lineIds: ids, value: value ?? '', label: t('work.subset.gesture', { field: label, count: ids.length }) });
    onClose();
    if (!done.ok) { void app.notifier.inform(app.say(done.refusal), { level: 'warning' }); return; }
    const said = subsetOutcomeText({ kept: ids.length - done.value.skipped.length, skipped: done.value.skipped }, value ? choices.find((choice) => choice.value === value)?.label ?? value : '', t, ids);
    app.notifier.note(said.note, done.value.written > 0 ? { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } } : undefined);
    if (said.skipped) void app.notifier.inform(said.skipped, { level: 'warning' });
  };
  return (
    <Dialog
      title={t('work.subset.title', { field: label, count: ids.length })} onClose={onClose} testId="work-subset"
      footer={<><Button onClick={onClose}>{t('kit.cancel')}</Button><Button variant="primary" onClick={apply} data-autofocus data-testid="work-subset-apply">{t('work.subset.apply')}</Button></>}
    >
      <Field id="work-subset-value" label={label}>
        <Select id="work-subset-value" label={label} choices={choices} value={value ?? ''} onChange={(next) => setValue(next === '' ? null : next)} />
      </Field>
    </Dialog>
  );
}
