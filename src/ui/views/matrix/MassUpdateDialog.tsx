// Mass Update (F-SMX-29, R-SMX-68..75): the fields of the family of the
// selection, each with a tick and a value; the confirmation says what will
// change before anything is written; one gesture.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { applyMass, checkMassField, massChoices, massFields, planMass, type MassDraft } from '../../../application/matrix/mass';
import type { MatrixModel } from '../../../application/matrix/model';
import { closingDetails, type MassEntry, type MassSelection } from '../../../domain/matrix/mass';
import { matrixRefusal } from '../../../domain/matrix/messages';
import type { MassField } from '../../../domain/matrix/options';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';

type Selected = Extract<MassSelection, { ok: true }>;

export interface MassDialogProps {
  model: MatrixModel;
  selection: Selected;
  onClose(): void;
}

interface Line { ticked: boolean; text: string; append: boolean }

const MAX_LISTED = 10;

export function MassUpdateDialog({ model, selection, onClose }: MassDialogProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const family = selection.family;
  const fields = massFields(model, family);
  const [lines, setLines] = useState<Record<string, Line>>(() => Object.fromEntries(fields.map((field) => [field.code, { ticked: false, text: '', append: field.kind === 'comment' }])));
  const [missing, setMissing] = useState<'' | 'skip' | 'create'>('');
  const [problem, setProblem] = useState('');
  const set = (code: string, patch: Partial<Line>): void => setLines({ ...lines, [code]: { ...lines[code]!, ...patch } });

  // R-SMX-69: the line that heads the form.
  const head = [
    t(`matrix.mass.selected.${family}`, { count: selection.records.filter((record) => record.id !== '').length }),
    family === 'item' && selection.empty > 0 ? t('matrix.mass.withoutItem', { count: selection.empty }) : '',
    family === 'subItem' && selection.empty > 0 ? t('matrix.mass.emptySubItems', { count: selection.empty }) : '',
    selection.hiddenRows > 0 ? t('matrix.mass.hiddenRows', { count: selection.hiddenRows }) : '',
  ].filter((part) => part !== '').join(', ');

  const details = (draft: MassDraft, captions: string): string => {
    const { counts, refusals } = draft.plan;
    const out = [
      t('matrix.mass.fields', { fields: captions }),
      `${t('matrix.mass.changes', { writes: counts.writes })}${counts.unchanged > 0 ? ` ${t('matrix.mass.held', { count: counts.unchanged })}` : ''}`,
      counts.created > 0 ? t('matrix.mass.created', { count: counts.created }) : '',
      counts.skipped > 0 ? t('matrix.mass.leftEmpty', { count: counts.skipped }) : '',
      // R-SMX-74: each count with its noun, singular or plural ("1 activity closed, and 2 open tasks closed with them").
      ...closingDetails(family, counts).map((line) => t(line.key, Object.fromEntries(Object.entries(line.counts).map(([name, part]) => [name, part.noun === '' ? part.count : t(`matrix.mass.n.${part.noun}`, { count: part.count })])))),
    ].filter((line) => line !== '');
    if (refusals.length > 0) {
      out.push(t('matrix.mass.leftAsIs'));
      for (const refusal of refusals.slice(0, MAX_LISTED)) {
        out.push(refusal.code === 'TOO_LONG' ? t('matrix.mass.tooLong', { label: refusal.label, field: refusal.reason, max: model.ctx.options.massMaxText ?? '' }) : t('matrix.mass.notCreated', { label: refusal.label, reason: refusal.reason }));
      }
      if (refusals.length > MAX_LISTED) out.push(t('matrix.mass.more', { count: refusals.length - MAX_LISTED }));
    }
    return out.join('\n');
  };

  const apply = (): void => {
    const ticked = fields.filter((field) => lines[field.code]!.ticked);
    // R-SMX-71: at least one field; each value by the rule of its kind; the choice for the missing items is required.
    if (ticked.length === 0) return setProblem(app.say(matrixRefusal('MX_MASS_NO_FIELD')));
    if (family === 'item' && selection.empty > 0 && missing === '') return setProblem(app.say(matrixRefusal('MX_MASS_CHOICE')));
    const entries: MassEntry[] = [];
    for (const field of ticked) {
      const line = lines[field.code]!;
      const append = field.kind === 'comment' && line.append;
      const read = checkMassField(model, family, field, line.text, append, { monthFirst: app.formats().monthFirst, noText: t('matrix.words.noText') });
      if (!read.ok) return setProblem(app.say(read.refusal));
      entries.push({ field, value: read.value, append });
    }
    const draft = planMass(model, selection, entries, missing === 'create');
    const captions = entries.map((entry) => `${entry.field.caption}${entry.field.kind === 'comment' ? ` (${t(entry.append ? 'matrix.mass.append' : 'matrix.mass.replace')})` : ''}`).join(', ');
    if (draft.plan.steps.length === 0) {
      // R-SMX-73: nothing to write.
      onClose();
      return void app.notifier.inform([t('matrix.mass.nothing'), draft.plan.refusals.length > 0 ? details(draft, captions) : ''].filter((part) => part !== '').join('\n\n'), { title: t('matrix.mass.title') });
    }
    onClose();
    const question = `${t(`matrix.mass.confirm.${family}`, { count: draft.plan.counts.records })}\n\n${details(draft, captions)}\n\n${t('matrix.mass.atOnce')}`;
    void app.notifier.confirm(question, { title: t('matrix.mass.title'), yes: t('matrix.mass.title') }).then((yes) => {
      if (!yes) return;
      const done = applyMass(model, draft, { label: t('matrix.gesture.mass') });
      if (!done.ok) return void app.notifier.inform(app.say(done.refusal), { title: t('matrix.mass.title'), level: 'warning' });
      const text = t(done.value.created > 0 ? 'matrix.mass.resultCreated' : 'matrix.mass.result', { ...done.value });
      app.notifier.note(text, { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
    });
  };

  const input = (field: MassField): JSX.Element => {
    const line = lines[field.code]!;
    const choices = field.kind === 'status' || field.kind === 'list' ? massChoices(model, family, field) : [];
    const common = { class: 'input', disabled: !line.ticked, 'aria-label': field.caption, 'data-field': field.code };
    if (choices.length > 0) {
      return (
        <select {...common} value={line.text} onChange={(event) => set(field.code, { text: event.currentTarget.value })}>
          {field.kind === 'status' ? null : <option value="" />}
          {field.kind === 'status' && line.text === '' ? <option value="" /> : null}
          {choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      );
    }
    if (field.kind === 'comment') {
      return (
        <div class="mx-mass__comment">
          <textarea {...common} rows={3} value={line.text} onInput={(event) => set(field.code, { text: event.currentTarget.value })} />
          <label><input type="radio" name={`mode-${field.code}`} checked={line.append} disabled={!line.ticked} onChange={() => set(field.code, { append: true })} /> {t('matrix.mass.append')}</label>
          <label><input type="radio" name={`mode-${field.code}`} checked={!line.append} disabled={!line.ticked} onChange={() => set(field.code, { append: false })} /> {t('matrix.mass.replace')}</label>
        </div>
      );
    }
    return <input {...common} value={line.text} placeholder={field.kind === 'date' ? 'yyyy-mm-dd' : undefined} onInput={(event) => set(field.code, { text: event.currentTarget.value })} />;
  };

  return (
    <Dialog
      title={t('matrix.mass.title')} onClose={onClose} wide testId="matrix-mass"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('matrix.mass.cancel')}</Button>
        <Button variant="primary" onClick={apply} data-testid="mass-apply">{t('matrix.mass.apply')}</Button>
      </>}
    >
      <p class="mx-mass__head" data-testid="mass-head">{head}</p>
      <p class="mx-help">{t('matrix.mass.help')}</p>
      <div class="mx-mass">
        {fields.map((field) => (
          <div key={field.code} class="mx-mass__row">
            <label class="mx-mass__tick">
              <input type="checkbox" checked={lines[field.code]!.ticked} data-tick={field.code} onChange={(event) => set(field.code, { ticked: event.currentTarget.checked })} /> {field.caption}
            </label>
            {input(field)}
          </div>
        ))}
        {family === 'item' && selection.empty > 0 ? (
          <div class="mx-mass__row">
            <span>{t('matrix.mass.missing', { count: selection.empty })}</span>
            <select class="input" value={missing} data-testid="mass-missing" aria-label={t('matrix.mass.missing', { count: selection.empty })} onChange={(event) => setMissing(event.currentTarget.value as '' | 'skip' | 'create')}>
              <option value="" />
              <option value="skip">{t('matrix.mass.missing.skip')}</option>
              <option value="create">{t('matrix.mass.missing.create')}</option>
            </select>
          </div>
        ) : null}
      </div>
      {problem ? <p class="mx-problem" role="alert" data-testid="mass-problem">{problem}</p> : null}
    </Dialog>
  );
}
