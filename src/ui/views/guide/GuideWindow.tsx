// The window of the setup assistant: the stages of the pack as a ribbon, the
// page of the step shown (its text, its question, its list on the shared
// grid, its commands), and the footer that walks the steps. It writes nothing
// itself: the lists and the commands write with their own rules (R-CFG-37).
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { factsOf, guideOf, guideState, setGuideState } from '../../../application/guide/context';
import { filteredEmptyText, newChosen } from '../../../domain/guide/lists';
import {
  backCaption, backStep, closeCaption, emptyText, holds, nextCaption, nextStep, NO_STEP, sentences, stageOf, stepOf, type GuideAction, type GuideFacts, type GuideStep,
} from '../../../domain/guide/model';
import { Button } from '../../kit/Button';
import { IconButton } from '../../kit/Button';
import { Segmented } from '../../kit/Segmented';
import { useApp, useDataVersion, useUi } from '../../shell/app-context';
import { RecordList } from '../records/RecordList';
import { DerivedStepList } from './DerivedStepList';
import { enterStep } from './commands';
import { guideUi, type GuideUiState } from './state';

function StepList({ step, ui, facts }: { step: GuideStep; ui: GuideUiState; facts: GuideFacts }): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  const list = step.list;
  const def = list ? ws.store.entityDef(list.entity) : undefined;
  if (!list || !def) return null;
  const known = new Set(ui.baseline[list.entity] ?? []);
  const living = ws.store.table(list.entity).all().filter((rec) => !ws.store.isHidden(list.entity, rec.id));
  const fresh = living.filter((rec) => !known.has(rec.id)).length;
  const onlyNew = newChosen(ui.filter, fresh);
  const nouns = { one: list.noun ?? def.label, many: list.nounPlural ?? def.labelPlural ?? def.label };
  const shown = onlyNew ? fresh : living.length;
  return (
    <section class="guide__list" data-testid="guide-list">
      <Segmented
        label={t('guide.list.filter')} value={onlyNew ? 'new' : 'all'} onChange={(value) => guideUi.set({ filter: value })}
        options={[{ value: 'new', label: t('guide.list.new', { count: fresh }) }, { value: 'all', label: t('guide.list.all', { count: living.length }) }]}
      />
      {shown === 0
        ? <p class="guide__empty" data-testid="guide-empty">{filteredEmptyText(living.length, onlyNew, '', emptyText(list, facts) ?? t('guide.list.empty'), nouns, t)}</p>
        : null}
      <RecordList
        key={`${step.id}.${onlyNew}`} entity={list.entity} testId="guide-records" only={onlyNew ? (rec) => !known.has(rec.id) : undefined}
        viewColumns={list.columns?.map((field) => ({ field }))}
      />
    </section>
  );
}

export function GuideWindow(): JSX.Element | null {
  const app = useApp();
  const { t, ws } = app;
  useDataVersion();
  const ui = useGuideUi();
  const selection = useUi((snapshot) => snapshot.selection);
  const guide = guideOf(ws);
  const step = guide ? stepOf(guide, ui.step) : undefined;
  if (!ui.open || !guide || !step) return null;
  const facts = factsOf(ws, guide, ui);
  const state = guideState(ws);
  const locked = ws.store.readOnly().on;
  const captions = { nextTo: t('guide.nextTo'), back: t('guide.back'), close: t('guide.close') };
  const go = (id: string): void => { if (id !== NO_STEP) enterStep(app, id); };
  const next = nextStep(guide, step.id, facts);
  const back = backStep(guide, step.id, facts);
  const done = step.done !== undefined && holds(step.done, facts);
  const canSkip = step.done !== undefined && !done && next !== NO_STEP && !locked;
  const answer = (value: string): void => { if (step.ask) setGuideState(ws, { answers: { ...state.answers, [step.ask.key]: value } }, { label: t('guide.gesture.answer') }); };
  const skip = (): void => {
    setGuideState(ws, { skipped: [...new Set([...state.skipped, step.id])] }, { label: t('guide.gesture.skip', { step: step.name }) });
    go(next);
  };
  const close = (): void => {
    // "Not now" on the opening page: the progress leaves the shell until the guide is opened again.
    if (step.closeCaption !== undefined && back === NO_STEP && next !== NO_STEP && !locked) setGuideState(ws, { later: true }, { label: t('guide.gesture.later') });
    guideUi.close();
  };
  // R-CFG-45: the part (a file) the line selected in a derived list names, for the commands that act on it.
  const part = step.list?.source !== undefined && ui.line?.step === step.id ? ui.line.part : '';
  const run = async (action: GuideAction): Promise<void> => {
    const ids = step.list && selection?.entity === step.list.entity ? selection.ids : [];
    if (action.selectFirst !== undefined && ids.length === 0) { app.notifier.note(action.selectFirst, { level: 'warning' }); return; }
    if (action.part !== undefined && part === '') { app.notifier.note(action.part.selectFirst, { level: 'warning' }); return; }
    if (action.closes) guideUi.close();
    const ran = await app.run(action.command, { args: { ...action.args, entity: action.args?.entity ?? step.list?.entity, ids, ...(action.part !== undefined ? { part } : {}) } });
    if (ran && action.flag) guideUi.set({ flags: [...new Set([...guideUi.get().flags, action.flag])] });
  };
  const stage = stageOf(guide, step.id);
  const summary = sentences(step.summary, facts);
  const remaining = sentences(step.remaining, facts, true);
  return (
    <aside class="guide" aria-label={guide.title} data-testid="guide-window">
      <header class="guide__header">
        <h1 class="guide__caption">{guide.title}</h1>
        <IconButton icon="close" label={t('kit.close')} onClick={close} />
      </header>
      <div class="guide__body">
      <ol class="guide__stages" aria-label={t('guide.stages')}>
        {guide.stages.map((candidate, index) => (
          <li key={candidate.id} class={`guide__stage${index === stage ? ' guide__stage--on' : index < stage ? ' guide__stage--past' : ''}`} aria-current={index === stage ? 'step' : undefined}>{candidate.label}</li>
        ))}
      </ol>
      <h2 class="guide__title" data-testid="guide-title">{step.title}{done ? <span class="guide__done" data-testid="guide-done"> ✓ {t('guide.done')}</span> : null}</h2>
      {step.text ? <p class="guide__text">{step.text}</p> : null}
      {step.items ? <ul class="guide__items">{step.items.map((item) => <li key={item}>{item}</li>)}</ul> : null}
      {step.required && step.required.length > 0 ? <p class="guide__required">{t('guide.required', { fields: step.required.join(', ') })}</p> : null}
      {step.ask ? (
        <fieldset class="guide__choices">
          {step.ask.choices.map((choice) => (
            <label key={choice.value} class="guide__choice">
              <input type="radio" name={`guide-${step.ask!.key}`} checked={facts.answers[step.ask!.key] === choice.value} disabled={locked} onChange={() => answer(choice.value)} data-testid={`guide-choice-${choice.value}`} />
              <span><strong>{choice.label}</strong>{choice.detail ? <small>{choice.detail}</small> : null}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {summary.map((line) => <p key={line} class="guide__text" data-testid="guide-summary">{line}</p>)}
      {ui.result?.step === step.id ? <p class="guide__text guide__result" role="status" data-testid="guide-result">{ui.result.text}</p> : null}
      {remaining.length > 0 ? (
        <div class="guide__remaining" data-testid="guide-remaining">
          <p>{step.remainingHeading ?? t('guide.remaining')}</p>
          {remaining.map((line) => <p key={line}>{line}</p>)}
        </div>
      ) : null}
      {step.actions && step.actions.length > 0 ? (
        <div class="guide__actions">
          {step.actions.map((action) => {
            const refusal = action.writes && locked ? t('guide.readOnly') : app.state(action.command, { args: { ...action.args, entity: action.args?.entity ?? step.list?.entity, ids: step.list && selection?.entity === step.list.entity ? selection.ids : [] } });
            // A command on the part of a line is greyed, with its note, while the line selected names none (V-311).
            const noPart = action.part !== undefined && part === '' && (step.list && selection?.entity === step.list.entity ? selection.ids : []).length > 0 ? action.part.note ?? action.part.selectFirst : undefined;
            const off = typeof refusal === 'string' ? refusal : !refusal.enabled ? refusal.reason ?? true : noPart ?? false;
            return <Button key={action.id} onClick={() => void run(action)} disabled={off} title={action.note} data-testid={`guide-action-${action.id}`}>{action.label}</Button>;
          })}
        </div>
      ) : null}
      {step.list?.source !== undefined ? <DerivedStepList step={step} ui={ui} /> : <StepList step={step} ui={ui} facts={facts} />}
      {step.help ? <p class="guide__help">{step.help}</p> : null}
      </div>
      <footer class="guide__footer">
          {back !== NO_STEP ? <Button onClick={() => go(back)} data-testid="guide-back">{backCaption(guide, step.id, facts, captions)}</Button> : null}
          {canSkip ? <Button variant="ghost" onClick={skip} data-testid="guide-skip">{t('guide.skip')}</Button> : null}
          <Button onClick={close} data-testid="guide-close">{closeCaption(guide, step.id, captions)}</Button>
          {guide.again && next === NO_STEP ? <Button onClick={() => go(guide.again!.step)} data-testid="guide-again">{guide.again.label}</Button> : null}
          {next !== NO_STEP ? <Button variant="primary" onClick={() => go(next)} data-testid="guide-next">{nextCaption(guide, step.id, facts, captions)}</Button> : null}
      </footer>
    </aside>
  );
}

export function useGuideUi(): GuideUiState {
  const [state, setState] = useState<GuideUiState>(guideUi.get());
  useEffect(() => guideUi.subscribe(() => setState(guideUi.get())), []);
  return state;
}
