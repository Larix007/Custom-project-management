// The batch creation of items from a matrix, in the three steps of the
// original wizard (F-SCH-35..37, F-SMX-41): 1. the lines - every living line
// of the sheet, filtered by project and searched (BatchLines); 2. the types
// and the values the new items share; 3. the review, a table of every draft
// with its resolved dates (BatchReview), where a row is edited or taken out,
// then ONE gesture. It is opened by the command `matrix.batch`, whatever the
// view shown (batch-command.tsx). Back and Next keep what was removed in the review while
// its pair stays selected and what was edited there (Edit…) keeps its values
// (R-SCH-128). One amount may be typed for all, unless the lines are in
// several currencies (R-SCH-126). The checks are those of the work engine
// and of the matrix (reviewDrafts / createBatch / commonProblem): nothing is
// decided here.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MatrixContext } from '../../../application/matrix/context';
import { amountCaption, batchAmount, batchLines, batchTypes, commonProblem, severalCurrencies } from '../../../application/matrix/batch';
import { buildDraft, createBatch, draftKey, editDraft, refusedBatchText, reviewDrafts, sortedReview, type Draft } from '../../../application/work/batch';
import { batchSummary, mergeText } from '../../../domain/matrix/batch';
import { isToCreate, mergeKeys, stillRemoved } from '../../../domain/work/batch';
import { itemOfType } from '../../../domain/work/model';
import { parseDateEntry } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { BatchLines } from './BatchLines';
import { BatchReview } from './BatchReview';
import { BatchRowEditor } from './BatchRowEditor';
import { BatchTypes } from './BatchTypes';
import { matrixWords } from './columns';

export interface BatchProps {
  ctx: MatrixContext;
  /** The line ticked at opening: the one of the remembered row (Smx_HeaderMenu: RunWizard("", m_groupId, type)); none: nothing is ticked. */
  rowIds: readonly string[];
  /** The root record the filter of step 1 starts on (the project shown). */
  rootId?: string;
  /** The type ticked at opening (the column the menu was opened on). */
  typeId?: string;
  onClose(): void;
}

type Step = 1 | 2 | 3;
const DATES = ['start', 'end', 'completedOn'] as const;
type DateKey = (typeof DATES)[number];

export function BatchDialog({ ctx, rowIds, rootId, typeId, onClose }: BatchProps): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { work, level, services } = ctx;
  // F-SCH-35: the wizard opens on its first step, the line of the remembered row ticked, the filter on its project.
  const [step, setStep] = useState<Step>(1);
  const offered = useMemo(() => batchLines(ctx), [ctx]);
  const allTypes = useMemo(() => batchTypes(ctx), [ctx]);
  const [root, setRoot] = useState(() => offered.find((line) => line.id === rowIds[0])?.rootId ?? (offered.some((line) => line.rootId === rootId) ? rootId ?? '' : ''));
  const [lines, setLines] = useState<string[]>(rowIds.filter((id) => offered.some((line) => line.id === id)));
  const [types, setTypes] = useState<string[]>(allTypes.some((type) => type.id === typeId) ? [typeId!] : []);
  const opened = useRef({ lines: lines.join('|'), types: types.join('|') });
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState<Record<DateKey, string>>({ start: '', end: '', completedOn: '' });
  const [comments, setComments] = useState('');
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [amountText, setAmountText] = useState('');
  // R-SCH-128: the drafts edited in the review, by pair; the pairs the review last showed; what Back then Next changed.
  const [edits, setEdits] = useState<ReadonlyMap<string, Draft>>(new Map());
  const [editing, setEditing] = useState<string | null>(null);
  const [shownKeys, setShownKeys] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState('');
  const amount = useMemo(() => batchAmount(ctx, lines), [ctx, lines.join('|')]);
  const several = severalCurrencies(amount);
  const captions = amount ? { [amount.field]: amount.caption } : {};
  const statuses = work.lists.offered(work.options.statusList).map((value) => value.value);
  const monthFirst = app.formats().monthFirst;
  const dateOf = (key: DateKey): string | null => (typed[key].trim() === '' ? null : parseDateEntry(typed[key], { monthFirst }));
  // R-SCH-126: in order, the first value that does not read is shown on its field.
  const invalid = DATES.find((key) => typed[key].trim() !== '' && dateOf(key) === null);
  // ... then a start after the end, an amount that is no number, negative, or typed for lines in several currencies.
  const problem = invalid ? null : commonProblem(ctx, { start: dateOf('start'), end: dateOf('end'), completedOn: dateOf('completedOn') }, amountText, lines);

  const built = useMemo(() => {
    const table = work.options.types ? work.reader.table(work.options.types.entity) : undefined;
    const common = {
      status: status === '' ? undefined : status, start: dateOf('start'), end: dateOf('end'), completedOn: dateOf('completedOn'),
      comments: comments.trim() === '' ? null : comments,
      extra: amount && amountText.trim() !== '' && !several ? { [amount.field]: amountText.trim() } : {},
    };
    const wanted = lines.flatMap((rowId) => types.map((id) => ({ rowId, type: table?.get(id) })).filter((pair) => pair.type !== undefined));
    // R-SCH-128: a row removed in the review stays removed while its pair stays selected.
    const merged = mergeKeys(wanted.map((pair) => draftKey({ level, id: pair.rowId }, pair.type!.id)), new Set(), new Set(), removed);
    // ... and a draft edited there keeps its values: the values of step 2 apply to the others.
    const drafts = wanted.filter((pair) => merged.plan.get(draftKey({ level, id: pair.rowId }, pair.type!.id)) !== 'removed')
      .map((pair) => edits.get(draftKey({ level, id: pair.rowId }, pair.type!.id)) ?? buildDraft(work, { level, id: pair.rowId }, pair.type!, common));
    return { wanted: [...merged.plan.keys()], drafts, list: sortedReview(reviewDrafts(services, drafts, captions)), removed: wanted.length - drafts.length };
  }, [ctx, types.join('|'), lines.join('|'), status, typed.start, typed.end, typed.completedOn, comments, removed, amountText, several, edits]);
  const editedCount = built.drafts.filter((draft) => draft.edited).length;
  const count = (verdict: string): number => built.list.filter((review) => review.verdict === verdict).length;
  const toCreate = built.list.filter((review) => isToCreate(review.verdict)).length;
  // R-SMX-94: the sentence that sums the batch up, in the nouns of the pack.
  const summary = batchSummary(
    { lines: lines.length, types: types.length, exists: count('exists'), refused: count('refused'), removed: built.removed, step },
    {
      line: t('matrix.batch.nouns.line'), type: t('matrix.batch.nouns.type'), item: t('matrix.batch.nouns.item'), noLine: t('matrix.batch.sum.noLine'), noType: t('matrix.batch.sum.noType'), noTypeYet: t('matrix.batch.sum.noTypeYet'),
      total: t('matrix.batch.sum.total'), existsOne: t('matrix.batch.sum.existsOne'), exists: t('matrix.batch.sum.exists'), removed: t('matrix.batch.sum.removed'), refused: t('matrix.batch.sum.refused'),
    },
  );
  // C-SCH-43: how many of the chosen lines already hold an item of the type ("2 of 3"); all of them: nothing would be created.
  const alreadyOn = (id: string): number => lines.filter((rowId) => itemOfType(work, { level, id: rowId }, id) !== undefined).length;

  const create = (): void => {
    const done = createBatch(services, built.drafts, captions);
    // F-SCH-37: every reason of every refused row, up to fifty, then how many more.
    if (!done.ok) return void app.notifier.inform(refusedBatchText(done.refusal, app.say, (more) => t('matrix.batch.moreErrors', { count: more })), { title: t('matrix.batch.title'), level: 'warning' });
    onClose();
    app.notifier.note(t('matrix.batch.done', { count: done.value.created.length, skipped: done.value.skipped }), { action: { label: t('shell.undo'), run: () => void app.run('core.undo') } });
  };
  const nextOff = step === 1 ? (lines.length === 0 ? t('matrix.batch.sum.noLine') : false)
    : types.length === 0 ? t('matrix.batch.pickType') : invalid ? t('matrix.batch.invalidDate', { field: t(`matrix.batch.${invalid}`) }) : problem ? app.say(problem.refusal) : false;
  const next = (): void => {
    setNote('');
    if (step === 1) {
      // R-SMX-94: one amount cannot be in several currencies: it is cleared, and said.
      if (several && amountText.trim() !== '') {
        setAmountText('');
        setNote(t('matrix.batch.amount.cleared', { codes: amount!.codes.join(', ') }));
      }
    } else {
      // R-SCH-128: what Back then Next changed, said only when edits were kept; a pair no longer selected loses its edit.
      // A row removed in the review is not one "removed" by the new choice; one whose pair is no longer selected is forgotten: selected again, it is new.
      const keys = built.drafts.map((draft) => draft.key);
      const merged = mergeKeys(built.wanted, shownKeys, new Set(edits.keys()), removed);
      if (shownKeys.size > 0) {
        setNote(mergeText(merged.added, merged.dropped, merged.keptEdits, {
          item: t('matrix.batch.nouns.item'), kept: t('matrix.batch.merge.kept'), changed: t('matrix.batch.merge.changed'),
          added: t('matrix.batch.merge.added'), removed: t('matrix.batch.merge.removed'), removedAlso: t('matrix.batch.merge.removedAlso'),
        }));
      }
      setEdits(new Map([...edits].filter(([key]) => keys.includes(key))));
      setShownKeys(new Set(keys));
      setRemoved(stillRemoved(removed, built.wanted));
    }
    setStep((step + 1) as Step);
  };
  const back = (): void => { setNote(''); setEditing(null); setStep((step - 1) as Step); };
  const plural = (key: string, count: number): string => (count <= 0 ? '' : t(`${key}.${count === 1 ? 'one' : 'many'}`, { count }));
  const editedDraft = editing === null ? undefined : built.drafts.find((draft) => draft.key === editing);
  const rowAmount = (draft: Draft): { field: string; caption: string } | undefined => {
    const own = batchAmount(ctx, [draft.line.id]);
    return own ? { field: own.field, caption: amountCaption(own) } : undefined;
  };
  // F-SCH-37: why nothing can be created, in the words of what is wrong.
  const createOff = count('refused') > 0 ? plural('matrix.batch.refused', count('refused'))
    : toCreate > 0 ? false : built.list.length > 0 && count('exists') === built.list.length ? t('matrix.batch.allExist') : t('matrix.batch.nothing');
  // Frm_BatchWizard.ConfirmClose: what the user chose or typed since the opening would be lost.
  const hasWork = step === 3 || lines.join('|') !== opened.current.lines || types.join('|') !== opened.current.types || status !== '' || amountText !== '' || comments !== '' || DATES.some((key) => typed[key] !== '');
  const close = (): void => {
    if (!hasWork) return onClose();
    void app.notifier.confirm(t('matrix.batch.closeAsk'), { title: t('matrix.batch.title') }).then((yes) => { if (yes) onClose(); });
  };
  // F-SCH-36 (Sch_Batch.AddNewActivityType): the form of a new type opens in front; the type it created is ticked, or said when it is not offered here.
  const typeEntity = work.options.types?.entity ?? '';
  const newOff = app.ws.store.readOnly().on ? t('readOnly.banner', { reason: app.ws.store.readOnly().reason ?? '' }) : false;
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  const newType = (): void => {
    setKnown(new Set(work.reader.table(typeEntity).all().map((rec) => rec.id)));
    const levelField = work.options.types?.fields.level;
    app.openCreate(typeEntity, levelField ? { [levelField]: level.key } : {});
  };
  useEffect(() => {
    if (!known) return;
    return app.ui.subscribe(() => {
      if (app.ui.get().drawer !== null) return;
      const added = app.ws.store.table(typeEntity).all().map((rec) => rec.id).filter((id) => !known.has(id));
      const offeredNow = new Set(batchTypes(ctx).map((type) => type.id));
      setKnown(null);
      setTypes((current) => [...current, ...added.filter((id) => offeredNow.has(id) && !current.includes(id))]);
      if (added.some((id) => !offeredNow.has(id))) void app.notifier.inform(t('matrix.batch.typeNotOffered'), { title: t('matrix.batch.newType'), level: 'warning' });
    });
  }, [known, ctx]);
  const dateRow = (key: DateKey): JSX.Element => (
    <label class="mx-mass__row"><span>{t(`matrix.batch.${key}`)}</span>
      <span>
        <input class="input" value={typed[key]} placeholder="yyyy-mm-dd" aria-invalid={invalid === key} data-testid={`batch-${key}`} onInput={(event) => setTyped({ ...typed, [key]: event.currentTarget.value })} />
        {invalid === key ? <span class="field__error" role="alert" data-testid="batch-problem">{t('matrix.batch.invalidDate', { field: t(`matrix.batch.${key}`) })}</span> : null}
      </span>
    </label>
  );

  return (
    <Dialog
      title={`${t('matrix.batch.title')} - ${t('matrix.batch.step', { step, of: 3 })}`} onClose={close} wide={step === 3 ? 'full' : true} testId="matrix-batch"
      footer={<>
        <Button variant="ghost" onClick={close}>{t('kit.cancel')}</Button>
        {step > 1 ? <Button onClick={back} data-testid="batch-back">{t('matrix.batch.back')}</Button> : null}
        {step < 3
          ? <Button variant="primary" disabled={nextOff} onClick={next} data-testid="batch-next">{t(step === 1 ? 'matrix.batch.next.types' : 'matrix.batch.next.review')}</Button>
          : <Button variant="primary" disabled={createOff} onClick={create} data-testid="batch-create">{toCreate === 0 ? t('matrix.batch.create.none') : t('matrix.batch.create', { count: toCreate })}</Button>}
      </>}
    >
      <p class="mx-help" data-testid="batch-summary">{summary}</p>
      {note !== '' ? <p class="mx-help" role="status" data-testid="batch-note">{note}</p> : null}
      {step === 1 ? (
        <BatchLines
          lines={offered} ticked={lines} onChange={setLines} rootId={root} onRoot={setRoot}
          rootWord={ctx.root ? '' : work.reader.entityDef(work.levels[0]?.entity ?? '')?.label ?? ''}
        />
      ) : step === 2 ? (
        <div class="mx-batch" data-testid="batch-step-2">
          <section>
            <h3>{t('matrix.batch.types')}</h3>
            <BatchTypes ctx={ctx} types={allTypes} ticked={types} lines={lines.length} alreadyOn={alreadyOn} onChange={setTypes} onNew={newType} newOff={newOff} />
          </section>
          <section>
            <h3>{t('matrix.batch.common')}</h3>
            <p class="mx-help">{t('matrix.batch.commonHelp')}</p>
            <label class="mx-mass__row"><span>{t('matrix.batch.status')}</span>
              <select class="input" value={status} onChange={(event) => setStatus(event.currentTarget.value)} data-testid="batch-status">
                <option value="" />
                {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            {DATES.map(dateRow)}
            {amount ? (
              <label class="mx-mass__row"><span>{amountCaption(amount)}</span>
                <span>
                  <input class="input" value={amountText} disabled={several} aria-invalid={problem?.key === 'amount'} data-testid="batch-amount" onInput={(event) => setAmountText(event.currentTarget.value)} />
                  {several ? <span class="muted" data-testid="batch-currencies">{t('matrix.batch.amount.several', { codes: amount.codes.join(', ') })}</span> : null}
                </span>
              </label>
            ) : null}
            {problem ? <p class="field__error" role="alert" data-testid="batch-problem" data-field={problem.key}>{app.say(problem.refusal)}</p> : null}
            <label class="mx-mass__row"><span>{t('matrix.batch.comments')}</span>
              <textarea class="input" rows={3} value={comments} onInput={(event) => setComments(event.currentTarget.value)} data-testid="batch-comments" />
            </label>
            {editedCount > 0 ? <p class="mx-help" data-testid="batch-edited">{plural('matrix.batch.edited', editedCount)}</p> : null}
          </section>
        </div>
      ) : (
        <section data-testid="batch-step-3">
          <h3>{t('matrix.batch.review')}</h3>
          {createOff !== false ? <p class={count('refused') > 0 ? 'field__error' : 'mx-help'} role="alert" data-testid={count('refused') > 0 ? 'batch-refused' : 'batch-nothing'}>{createOff}</p> : null}
          <BatchReview ctx={ctx} types={allTypes} reviews={built.list} missing={matrixWords(app).missing} onEdit={setEditing} onRemove={(key) => setRemoved(new Set([...removed, key]))} />
          {editedDraft ? (
            <BatchRowEditor
              key={editedDraft.key} draft={editedDraft} review={built.list.find((review) => review.draft.key === editedDraft.key)} statuses={statuses} amount={rowAmount(editedDraft)}
              onCancel={() => setEditing(null)}
              onApply={(patch) => { setEdits(new Map([...edits, [editedDraft.key, editDraft(editedDraft, patch)]])); setEditing(null); }}
            />
          ) : null}
          {count('refused') > 0 ? (
            <Button size="sm" variant="ghost" onClick={() => setRemoved(new Set([...removed, ...built.list.filter((review) => review.verdict === 'refused').map((review) => review.draft.key)]))} data-testid="batch-remove-refused">{t('matrix.batch.removeRefused')}</Button>
          ) : null}
          {built.removed > 0 ? <Button size="sm" variant="ghost" onClick={() => setRemoved(new Set())} data-testid="batch-restore">{t('matrix.batch.restore', { count: built.removed })}</Button> : null}
        </section>
      )}
    </Dialog>
  );
}
