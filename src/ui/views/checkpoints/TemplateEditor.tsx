// The checkpoint templates as a working copy (F-CFG-17..19, R-CFG-28, R-CFG-29):
// new, duplicate, rename, delete, restore the delivered checkpoints, edit each
// checkpoint — nothing is written before Save, which validates the copy as a
// whole, lists every reason when it does not stand, and writes in one gesture.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { checkpointOptions } from '../../../application/checkpoints/context';
import { copyProblems, levelFacts, loadCopy, restoredGates, saveCopy, templateUse } from '../../../application/checkpoints/template-editor';
import { contextOf } from '../../../application/work/context';
import { addTemplate, gatesOf, keepOfLevel, newGateId, removeTemplate, requiredWithClosing, toggleRequired, type GateDraft, type TemplateCopy } from '../../../domain/checkpoints/templates';
import { Button, IconButton } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { TextInput } from '../../kit/inputs';
import { Select } from '../../kit/Select';
import { Toggle } from '../../kit/Segmented';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export function TemplateEditor({ onClose }: { onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const services = servicesOf(app);
  const options = checkpointOptions(app.ws).derived;
  const stored = useMemo(() => loadCopy(services), []);
  const facts = useMemo(() => levelFacts(services), []);
  const [copy, setCopy] = useState<TemplateCopy>(stored);
  const [selected, setSelected] = useState(stored.templates[0]?.id ?? '');
  const [assign, setAssign] = useState(false);
  const [problems, setProblems] = useState('');
  const dirty = copy !== stored;
  const change = (next: TemplateCopy): void => { setCopy(next); setProblems(''); };
  const template = copy.templates.find((candidate) => candidate.id === selected);
  const gates = template ? gatesOf(copy, template.id) : [];
  const ctx = contextOf(app.ws);
  const followers = (id: string): number => (ctx ? templateUse(ctx, id).living : 0);
  const setGate = (id: string, next: GateDraft): void => change({ ...copy, gates: copy.gates.map((gate) => (gate.id === id ? next : gate)) });
  const add = (from?: string): void => {
    const model = from ? copy.templates.find((candidate) => candidate.id === from) : undefined;
    const made = addTemplate(copy, options?.templatePrefix ?? 'TPL-', model ? t('checkpoints.templates.copyOf', { name: model.name }) : t('checkpoints.templates.newName'), from);
    change(made.copy);
    setSelected(made.id);
  };
  const close = async (): Promise<void> => {
    if (dirty && !(await app.notifier.confirm(t('checkpoints.templates.discard'), { title: t('checkpoints.templates.unsaved'), level: 'warning' }))) return;
    onClose();
  };
  const save = (): void => {
    const text = copyProblems(services, copy);
    if (text !== '') { setProblems(text); return; }
    const done = saveCopy(services, copy, t('checkpoints.gesture.templates'), assign && template ? template.id : undefined);
    if (!done.ok) { setProblems(done.refusal.message); return; }
    app.notifier.note(t('checkpoints.templates.saved') + (done.value.assigned > 0 && template ? ` ${t('checkpoints.templates.assigned', { count: done.value.assigned, name: template.name })}` : ''));
    onClose();
  };
  const levelChoices = facts.keys.map((key) => ({ value: key, label: facts.label(key) }));

  return (
    <Dialog
      title={t('checkpoints.templates')} onClose={() => void close()} wide testId="checkpoint-templates"
      footer={(
        <>
          {template ? <span data-testid="cp-assign"><Toggle checked={assign} onChange={setAssign} label={t('checkpoints.templates.assign')} /></span> : null}
          <Button onClick={() => void close()}>{t('kit.cancel')}</Button>
          <Button variant="primary" onClick={save} disabled={!dirty && !assign} data-testid="cp-save">{t('checkpoints.templates.save')}</Button>
        </>
      )}
    >
      <p class="dialog__text">{t('checkpoints.templates.lead')}</p>
      {problems !== '' ? <pre class="cp-templates__problems" role="alert" data-testid="cp-problems">{problems}</pre> : null}
      <div class="cp-templates">
        <div class="cp-templates__list">
          {copy.templates.length === 0 ? <p class="gate__none">{t('checkpoints.templates.none')}</p> : null}
          {copy.templates.map((candidate) => (
            <button
              key={candidate.id} type="button" class={`cp-templates__item${candidate.id === selected ? ' cp-templates__item--on' : ''}`}
              data-testid={`cp-template-${candidate.id}`} onClick={() => setSelected(candidate.id)}
            >
              <span>{candidate.name || candidate.id}</span>
              <span class="cp-templates__note">{candidate.id} · {t('checkpoints.templates.followers', { count: followers(candidate.id) })}</span>
            </button>
          ))}
          <div class="cp-templates__actions">
            <Button size="sm" icon="plus" onClick={() => add()} data-testid="cp-new">{t('checkpoints.templates.new')}</Button>
            <Button size="sm" icon="copy" onClick={() => add(selected)} disabled={!template} data-testid="cp-duplicate">{t('checkpoints.templates.duplicate')}</Button>
            <Button
              size="sm" icon="trash" variant="ghost" disabled={!template} data-testid="cp-delete"
              onClick={() => { const next = removeTemplate(copy, selected); change(next); setSelected(next.templates[0]?.id ?? ''); }}
            >{t('checkpoints.templates.delete')}</Button>
          </div>
        </div>
        {template ? (
          <div class="cp-templates__body">
            <Field id="cp-name" label={t('checkpoints.templates.name')} required>
              <TextInput
                id="cp-name" value={template.name} required
                onInput={(name) => change({ ...copy, templates: copy.templates.map((candidate) => (candidate.id === template.id ? { ...candidate, name } : candidate)) })}
              />
            </Field>
            {gates.map((gate) => {
              const ofLevel = facts.types.filter((type) => type.level === gate.level);
              return (
                <div key={gate.id} class="cp-templates__gate" data-testid={`cp-gate-${gate.id}`}>
                  <div class="cp-templates__row">
                    <Field id={`cp-gate-name-${gate.id}`} label={t('checkpoints.templates.gateName')}>
                      <TextInput id={`cp-gate-name-${gate.id}`} value={gate.name} onInput={(name) => setGate(gate.id, { ...gate, name })} />
                    </Field>
                    <Field id={`cp-gate-level-${gate.id}`} label={t('checkpoints.templates.level')}>
                      <Select
                        id={`cp-gate-level-${gate.id}`} label={t('checkpoints.templates.level')} choices={levelChoices} value={gate.level}
                        onChange={(level) => { if (level) setGate(gate.id, keepOfLevel(gate, level, facts.active)); }}
                      />
                    </Field>
                    <Field id={`cp-gate-closing-${gate.id}`} label={t('checkpoints.templates.closing')}>
                      <Select
                        id={`cp-gate-closing-${gate.id}`} label={t('checkpoints.templates.closing')} clearable searchable placeholder={t('checkpoints.templates.noClosing')}
                        choices={ofLevel.map((type) => ({ value: type.code, label: type.name, note: type.code }))} value={gate.closing === '' ? null : gate.closing}
                        onChange={(closing) => setGate(gate.id, { ...gate, closing: closing ?? '', required: requiredWithClosing(gate.required, closing ?? '') })}
                      />
                    </Field>
                    <IconButton icon="trash" label={t('checkpoints.templates.removeGate')} onClick={() => change({ ...copy, gates: copy.gates.filter((other) => other.id !== gate.id) })} />
                  </div>
                  <div>
                    <div class="field__label">{t('checkpoints.templates.required')}</div>
                    <div class="cp-templates__types">
                      {ofLevel.map((type) => (
                        <label key={type.code} class="cp-templates__type">
                          <input
                            type="checkbox" checked={gate.required.includes(type.code)} disabled={type.code === gate.closing}
                            onChange={() => setGate(gate.id, toggleRequired(gate, type.code))}
                          />
                          {type.name}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
            <div class="cp-templates__actions">
              <Button
                size="sm" icon="plus" data-testid="cp-add-gate"
                onClick={() => change({ ...copy, gates: [...copy.gates, { id: newGateId(copy, template.id), template: template.id, name: '', level: facts.keys[0] ?? '', closing: '', required: [], sort: (gates.at(-1)?.sort ?? 0) + 10 }] })}
              >{t('checkpoints.templates.addGate')}</Button>
              {(options?.defaults.length ?? 0) > 0 ? (
                <Button
                  size="sm" icon="restore" data-testid="cp-restore"
                  onClick={async () => {
                    if (!(await app.notifier.confirm(t('checkpoints.templates.restoreConfirm', { name: template.name }), { title: t('checkpoints.templates.restore') }))) return;
                    change({ ...copy, gates: [...copy.gates.filter((gate) => gate.template !== template.id), ...restoredGates(services, template.id)] });
                  }}
                >{t('checkpoints.templates.restore')}</Button>
              ) : null}
            </div>
          </div>
        ) : <p class="gate__none">{t('checkpoints.templates.none')}</p>}
      </div>
    </Dialog>
  );
}
