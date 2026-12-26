// Saving the window of a record: the form parts of the pack first (what they
// refuse, what they ask, the save they take), the generic use case otherwise.
// A creation "one record per value picked" writes them all as ONE gesture and
// says which were refused. One history entry per save (architecture § 8 bis A).
import { refusedText, type ManyOutcome } from '../../../domain/config/form-windows';
import type { Rec, Refusal } from '../../../domain/model/records';
import type { EntityDef } from '../../../domain/model/schema';
import { nextSortValue, recordTitle, sortFieldOf, type DraftProblem } from '../../../domain/records';
import type { FormPartInput } from '../../../application/plugins/form-parts';
import { createRecord, updateRecord } from '../../../application/records/actions';
import { createEach } from '../../../application/records/create-each';
import type { FormState } from '../../kit/form';
import type { App } from '../../shell/app-model';
import { writeAsks, writeTakeover } from './asked-writes';
import { siblingsOf } from './commands';
import { partProblem, partQuestions, partSave, partValues, type RecordWindow } from './window';
import { drawerTabs, windowTab, type WantedTab } from './window-state';

export interface SaveRequest {
  values: Record<string, unknown>;
  state: FormState;
  input: FormPartInput;
  /** The name of the gesture in the history. */
  label: string;
  /** The list window the form was asked from: a record created there goes back to it. */
  origin?: WantedTab;
}

// R-GAP-07: a refusal that gives its reasons together is listed one reason per line.
const asProblems = (refusal: Refusal): DraftProblem[] => (refusal.reasons ?? [refusal]).map((reason) => ({ field: reason.field, code: reason.code, message: reason.message, params: reason.params }));

/**
 * Asks the questions of the parts, then those the features ask before any write of the record (R-BUD-87: the same
 * as a list asks for a cell typed or pasted), in order and once each; false at the first No (the form stays as typed).
 */
async function agreed(app: App, win: RecordWindow, request: SaveRequest, values: Record<string, unknown> = request.values): Promise<boolean> {
  const before = request.input.record;
  const questions = [
    ...partQuestions(app, win, request.input, { values, label: request.label }),
    ...writeAsks(app, request.input.entity, [{ ...(before ? { id: before.id, before } : {}), values }]).map((ask) => ask.question),
  ];
  for (const question of new Set(questions)) {
    if (!await app.notifier.confirm(question, { title: request.label })) return false;
  }
  return true;
}

/** F-SCH-12, F-SCH-24: creates the record(s) of the window. Returns the problems to show, or nothing once saved. */
export async function saveCreation(app: App, def: EntityDef, win: RecordWindow, request: SaveRequest): Promise<DraftProblem[] | undefined> {
  const { ws, notifier, t } = app;
  const many = win.spec.many;
  const picks: (string | undefined)[] = many && request.state.many.length > 0 ? [...request.state.many] : [undefined];
  const valuesOf = (pick: string | undefined): Record<string, unknown> => {
    const values = { ...request.values, ...partValues(app, win, request.input), ...(many && pick !== undefined ? { [many.field]: pick } : {}) };
    const sortField = sortFieldOf(def)?.key;
    // A catalogue that places its new records itself (R-CFG-19) is given no order here.
    if (sortField && values[sortField] === undefined && def.options?.autoPlace === undefined) {
      values[sortField] = nextSortValue(siblingsOf(app, def, { id: '', _v: 0, ...values }), sortField);
    }
    return values;
  };
  const known = partProblem(app, win, request.input, { values: valuesOf(picks[0]), label: request.label });
  if (known) return asProblems(known);
  if (!await agreed(app, win, request)) return [];

  const { created, refused } = createEach<string | undefined>(ws.store, { label: request.label }, picks, (pick) => {
    const save = { values: valuesOf(pick), label: request.label };
    return partSave(app, win, request.input, save) ?? createRecord(ws.store, def.key, save.values, { label: request.label });
  });

  const manyField = many ? def.fields.find((field) => field.key === many.field) : undefined;
  const outcome: ManyOutcome = {
    created: created.length,
    refused: refused.map((item) => ({ label: manyField && item.item ? app.refLabel(manyField, item.item) : '', reason: app.say(item.refusal) })),
  };
  if (created.length === 0) {
    return picks.length === 1 ? asProblems(refused[0]!.refusal) : [{ code: 'MANY_REFUSED', message: refusedText(many, outcome.refused, t('records.refusedHeading')) }];
  }
  app.ui.set({ drawer: null });
  const first = created[0]!;
  const params = { label: def.label, title: recordTitle(def, first, ws.store), count: created.length };
  notifier.note(created.length > 1 ? t(win.spec.notes?.createdMany ?? 'records.createdMany', { ...params, items: def.labelPlural }) : win.spec.notes?.created ? t(win.spec.notes.created, params) : t('records.created', params));
  if (outcome.refused.length > 0) void notifier.inform(refusedText(many, outcome.refused, t('records.refusedHeading')), { level: 'warning' });
  // A new project is opened at once: that is where its content is entered.
  if (def.key === app.projectEntity) app.navigate({ page: 'project', projectId: first.id });
  // A record added from a list window goes back to its list (the tasks of the activity it was added to).
  const home = win.feature.windows?.find((spec) => spec.entity === def.key);
  const parentId = home ? first[home.parentField] : undefined;
  const parentKey = home ? def.fields.find((field) => field.key === home.parentField)?.ref : undefined;
  const from = request.origin;
  if (home && parentKey && typeof parentId === 'string' && from?.entity === parentKey && from.id === parentId && from.tab === windowTab(home.id) && ws.store.table(parentKey).get(parentId)) {
    drawerTabs.want({ entity: parentKey, id: parentId, tab: windowTab(home.id) });
    app.openRecord(parentKey, parentId);
  }
  return undefined;
}

/** F-SCH-13, F-SCH-25: saves what the window changed of its record. Returns the problems to show, or nothing once saved. */
export async function saveEdit(app: App, def: EntityDef, win: RecordWindow, record: Rec, request: SaveRequest): Promise<DraftProblem[] | undefined> {
  const { ws, notifier, t } = app;
  const values = { ...request.values, ...partValues(app, win, request.input) };
  // R-CFG-23: a feature may save this record itself, once it asked more than a Yes; a Cancel leaves the form as typed.
  const taken = writeTakeover(app, def.key, { id: record.id, before: record, values }, true);
  if (taken) {
    if (!await agreed(app, win, request) || !await taken()) return [];
    app.ui.set({ drawer: null });
    return undefined;
  }
  // An unchanged form writes nothing (R-APP-31).
  if (Object.keys(values).length === 0) {
    app.ui.set({ drawer: null });
    return undefined;
  }
  const save = { values, label: request.label };
  const known = partProblem(app, win, request.input, save);
  if (known) return asProblems(known);
  if (!await agreed(app, win, request)) return [];
  const updated = partSave(app, win, request.input, save)
    ?? updateRecord(ws.store, def.key, record.id, values, { expectedVersion: record._v, gesture: { label: request.label } });
  if (!updated.ok) return asProblems(updated.refusal);
  notifier.note(win.spec.notes?.updated ? t(win.spec.notes.updated, { label: def.label }) : t('records.saved', { label: def.label }));
  return undefined;
}
