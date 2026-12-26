// F-CFG-21: the generic "pick many into a working copy" window (Add Activities of a Phase Template in the Tracker
// pack). The candidates still open are listed in the shared grid; "Add Selected" walks the rows selected: each
// joins the working copy, checked by the rules of the store against the picks before it; a candidate the copy
// already reserves asks its own values first. Everything kept is then written as ONE gesture.
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { addPicks, keepPick, startPicking, type PickSession } from '../../../application/records/pick-many';
import type { EntityDef } from '../../../domain/model/schema';
import { nounOf, pickCandidates, pickManyOf, pickText, recordTitle, type PickCandidate, type PickManySpec } from '../../../domain/records';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { Field } from '../../kit/Field';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';
import type { App } from '../../shell/app-model';
import { recordColumns, type Row } from './columns';
import { pickManyDialogs, type PickManyState } from './pick-state';

interface Walk {
  session: PickSession;
  /** The candidates still to add, in the order of the list. */
  queue: PickCandidate[];
  /** The candidate whose own values are asked, with those the copy holds. */
  asking?: { candidate: PickCandidate; held: string };
  /** Why a candidate was left out. */
  refused: string[];
}

/** The words of the window: those of the pack, else those of the engine, with the names of this list. */
function wordsOf(app: App, def: EntityDef, spec: PickManySpec, parent: string): (key: Parameters<typeof pickText>[1], params?: Record<string, unknown>) => string {
  const source = app.ws.store.entityDef(def.fields.find((field) => field.key === spec.field)?.ref ?? '');
  const reserve = def.fields.find((field) => field.key === spec.reserve);
  const allowed = reserve?.list ? app.ws.lists.values(reserve.list).filter((value) => value.active).map((value) => value.value) : [];
  const names = {
    parent, item: nounOf(def.label), items: nounOf(def.labelPlural), sources: nounOf(source?.labelPlural ?? ''), field: reserve?.label ?? '',
    values: allowed.length > 0 ? allowed.join(', ') : app.t('records.pick.noValue'),
  };
  return (key, params = {}) => pickText(spec, key, app.t(`records.pick.${key}`, { ...names, ...params }), { ...names, ...params });
}

function PickMany({ target, def, spec }: { target: PickManyState; def: EntityDef; spec: PickManySpec }): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const close = (): void => pickManyDialogs.set(null);
  const parentDef = ws.store.entityDef(def.fields.find((field) => field.key === spec.within)?.ref ?? '');
  const parentRec = parentDef ? ws.store.table(parentDef.key).get(target.parentId) : undefined;
  const say = wordsOf(app, def, spec, parentDef && parentRec ? recordTitle(parentDef, parentRec, ws.store) : target.parentId);
  const [selected, setSelected] = useState<string[]>([]);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');

  const opening = useMemo(() => startPicking(ws.store, def, spec, target.parentId), [def.key, target.parentId]);
  const candidates = useMemo(() => pickCandidates(ws.store, def, spec, opening.copy), [opening]);
  const sourceDef = ws.store.entityDef(def.fields.find((field) => field.key === spec.field)?.ref ?? '');
  const columns = useMemo((): GridColumn<Row>[] => {
    if (!sourceDef) return [];
    const built = recordColumns(app, sourceDef, { viewColumns: spec.columns.map((field) => ({ field, editable: false })) }).columns;
    const held = new Map(candidates.map((candidate) => [candidate.id, candidate.held]));
    return spec.reserve ? [...built, { id: '_held', title: say('reserveColumn'), kind: 'text', width: 160, value: (row) => held.get(row.rec.id) ?? '', text: (row) => held.get(row.rec.id) ?? '' }] : built;
  }, [candidates, sourceDef?.key]);
  const rows = useMemo((): Row[] => candidates.map((candidate) => ({ rec: candidate.rec, depth: 0, hasChildren: false })), [candidates]);

  /** Writes what the walk kept (one gesture), says how many were added and what was left out. */
  const finish = (done: Walk): void => {
    const label = say('title');
    const outcome = done.session.kept.length > 0 ? addPicks(ws.store, def.key, done.session.kept, { label }) : { created: [], refused: [] };
    const refused = [...done.refused, ...outcome.refused.map((item) => app.say(item.refusal))];
    close();
    if (outcome.created.length > 0) {
      app.notifier.note(say(outcome.created.length === 1 ? 'addedOne' : 'addedMany', { count: outcome.created.length }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
      app.ui.set({ selection: { entity: def.key, ids: outcome.created.map((rec) => rec.id) } });
    }
    if (refused.length > 0) void app.notifier.inform([t('records.refusedHeading'), ...refused.map((line) => `- ${line}`)].join('\n'), { title: label, level: 'warning' });
  };

  /** Adds the candidates of the queue one after the other, until one asks its values or none is left. */
  const advance = (from: Walk): void => {
    let { session } = from;
    const refused = [...from.refused];
    const queue = [...from.queue];
    while (queue.length > 0) {
      const candidate = queue.shift()!;
      const step = keepPick(ws.store, def, spec, session, candidate.id);
      if (step.kind === 'kept') session = step.session;
      else if (step.kind === 'refused') refused.push(`${candidate.label}: ${app.say(step.refusal)}`);
      else if (step.kind === 'ask') {
        setTyped('');
        setProblem('');
        return setWalk({ session, queue, refused, asking: { candidate, held: step.held } });
      }
    }
    finish({ session, queue, refused });
  };

  /** The values typed for the candidate asked about: kept when the rules accept them, said when they do not. */
  const answer = (): void => {
    if (!walk?.asking) return;
    const { candidate } = walk.asking;
    if (typed.trim() === '') return setProblem(say('reserveRequired', { label: candidate.label, pick: candidate.id }));
    const step = keepPick(ws.store, def, spec, walk.session, candidate.id, typed.trim());
    if (step.kind === 'refused') return setProblem(app.say(step.refusal));
    advance({ session: step.kind === 'kept' ? step.session : walk.session, queue: walk.queue, refused: walk.refused });
  };

  if (walk?.asking) {
    const { candidate, held } = walk.asking;
    const skip = (): void => advance({ session: walk.session, queue: walk.queue, refused: walk.refused });
    return (
      <Dialog
        title={say('reserveTitle')} onClose={skip} testId="pick-many-reserve"
        footer={<><Button onClick={skip} data-testid="pick-many-skip">{t('kit.cancel')}</Button><Button variant="primary" onClick={answer} data-testid="pick-many-answer">{t('kit.ok')}</Button></>}
      >
        <p>{say('reserveHeld', { label: candidate.label, pick: candidate.id, held })}</p>
        <Field id="pick-many-values" label={say('reservePrompt')} error={problem === '' ? undefined : problem}>
          <input
            id="pick-many-values" class="input" value={typed} data-autofocus data-testid="pick-many-values"
            onInput={(event) => setTyped((event.target as HTMLInputElement).value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); answer(); } }}
          />
        </Field>
        <p class="muted">{say('reserveNote')}</p>
      </Dialog>
    );
  }

  const picked = candidates.filter((candidate) => selected.includes(candidate.id));
  const add = (): void => advance({ session: opening, queue: picked, refused: [] });
  return (
    <Dialog
      title={say('title')} onClose={close} wide testId="pick-many"
      footer={(
        <>
          <Button onClick={close}>{t('kit.cancel')}</Button>
          <Button variant="primary" disabled={picked.length === 0 ? t('records.pick.select') : false} onClick={add} data-autofocus data-testid="pick-many-add">{say('action')}</Button>
        </>
      )}
    >
      <p class="muted" data-testid="pick-many-note">{say('note')}</p>
      {candidates.length === 0 ? <p data-testid="pick-many-none">{t('records.pick.none')}</p> : (
        <DataGrid<Row>
          columns={columns} rows={rows} rowId={(row) => row.rec.id} label={say('title')} embedded={{ maxRows: 14, status: true }}
          testId="pick-many-grid" onSelectionChange={(ids) => setSelected(ids)}
        />
      )}
    </Dialog>
  );
}

/** The overlay: shows the window a list asked for, when its entity still describes one and the parent still exists. */
export function PickManyDialogs(): JSX.Element | null {
  const app = useApp();
  const [, refresh] = useState(0);
  useEffect(() => pickManyDialogs.subscribe(() => refresh((n) => n + 1)), []);
  const target = pickManyDialogs.get();
  const def = target ? app.ws.store.entityDef(target.entity) : undefined;
  const spec = pickManyOf(def);
  return target && def && spec ? <PickMany key={`${target.entity}:${target.parentId}`} target={target} def={def} spec={spec} /> : null;
}
