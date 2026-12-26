// Numbered, idempotent updates of the delivered data (R-APP-57..61). An
// update ADDS what is missing and corrects a delivered value only while it is
// still as delivered: what the team changed is never rewritten.
import { META } from '../../domain/model/kernel';
import type { ConfigPack, PackUpdate } from '../../domain/model/pack';
import { isRefusalError, type GestureInfo, type Refusal } from '../../domain/model/records';
import { plainGestureNames, type GestureNamer, type SettingsService } from '../ports/services';
import type { Store, Writer } from '../ports/store';
import { updateRegistryProblem } from '../../domain/config/effective-pack';
import { isLeftAlone, labelsOf, leftAloneText, runStep, stepsOf, type OpOutcome, type UpdateStep } from './update-ops';

/** A procedure registered by the pack's code for a `custom` operation; returns what it did, as labels. */
export type UpdateHandler = (w: Writer, args: Record<string, unknown>) => string[];

const installed = new WeakMap<object, Map<string, UpdateHandler>>();

/**
 * A feature installs, for one workspace, a procedure the packs may name in a `custom` operation (F-CFG-41):
 * it runs wherever the updates of that workspace run, the handlers handed by the caller coming first.
 */
export function installUpdateHandler(store: Store, name: string, handler: UpdateHandler): void {
  const known = installed.get(store) ?? new Map<string, UpdateHandler>();
  known.set(name, handler);
  installed.set(store, known);
}

export interface UpdateContext {
  store: Store;
  pack: ConfigPack;
  settings: SettingsService;
  handlers?: Record<string, UpdateHandler>;
  /** How the updates are named in the history. */
  name?: GestureNamer;
  /** Application log (R-APP-60). */
  log?: (level: 'INFO' | 'WARN', message: string) => void;
}

export interface UpdateOptions {
  /** Runs every update whatever the counter: creation of a workspace, reset with restoration (R-APP-59). */
  fromZero?: boolean;
  /** False when the workspace is not at the schema of the engine: the updates wait. */
  schemaCurrent?: boolean;
}

export interface UpdateReport {
  /** Numbers of the updates done by this run. */
  done: number[];
  /** What the updates did; empty when there was nothing to do. */
  labels: string[];
  /** Labels starting with "WARNING": shown to the user (R-APP-61). */
  warnings: string[];
  /** Delivered values the team changed, left as they are. */
  kept: string[];
  /** Corrections and records the rules of the workspace refused: left out alone, each with its reason (R-IMP-75). */
  refused: string[];
  /** The lines of the application log this run gives (R-APP-60), whoever ran it. */
  journal: { level: 'INFO' | 'WARN'; message: string }[];
  /** Why nothing ran (read-only, schema), when it is so. */
  deferred?: string;
  failed?: { number: number; problem: string };
  /** "Workspace data updated: a, b." or "" when nothing was done; what was left out is said with it. */
  summary: string;
}

/** The parts of a label joined: "a, b". */
function summaryOf(ctx: UpdateContext, labels: readonly string[]): string {
  if (labels.length === 0) return '';
  const list = labels.join(', ');
  return (ctx.name ?? plainGestureNames)('update.summary', `Workspace data updated: ${list}.`, { labels: list });
}

/**
 * The first step of an update the rules of the store refuse, when it can be left out alone: the steps are tried
 * one more each time, for nothing (`Store.probe`); undefined when the update cannot do without it.
 */
function refusedStep(ctx: UpdateContext, steps: readonly UpdateStep[], custom: (name: string) => UpdateHandler | undefined): { step: UpdateStep; refusal: Refusal } | undefined {
  for (let count = 1; count <= steps.length; count += 1) {
    const refusal = ctx.store.probe((w) => { for (const step of steps.slice(0, count)) runStep(w, step, ctx, { labels: [], kept: [] }, custom); });
    if (refusal) return isLeftAlone(steps[count - 1]!, refusal) ? { step: steps[count - 1]!, refusal } : undefined;
  }
  return undefined;
}

type UpdateOutcome = { problem: string } | { problem: ''; labels: string[]; kept: string[]; left: string[] };

/**
 * One update in one transaction. A correction the rules refuse (a name another record carries) is left out alone and said;
 * the rest of the update goes on (R-IMP-75). Any other failure takes the whole update back.
 */
function runUpdate(ctx: UpdateContext, update: PackUpdate, gesture: GestureInfo): UpdateOutcome {
  const custom = (name: string): UpdateHandler | undefined => ctx.handlers?.[name] ?? installed.get(ctx.store)?.get(name);
  const left: string[] = [];
  let steps = update.ops.flatMap(stepsOf);
  for (;;) {
    const outcome: OpOutcome = { labels: [], kept: [] };
    try {
      ctx.store.tx(gesture, (w) => { for (const step of steps) runStep(w, step, ctx, outcome, custom); });
      return { problem: '', labels: [...labelsOf(outcome), ...left], kept: outcome.kept, left };
    } catch (error) {
      if (!isRefusalError(error)) return { problem: error instanceof Error ? error.message : String(error) };
      const alone = refusedStep(ctx, steps, custom);
      if (!alone) return { problem: error.refusal.message };
      left.push(leftAloneText(ctx.store, alone.step, alone.refusal, ctx));
      steps = steps.filter((step) => step !== alone.step);
    }
  }
}

/**
 * Runs the updates this workspace has not received yet, in order. Each one
 * is atomic: its rows are committed, THEN its counter; a failure rolls its
 * rows back, leaves the counter, and the next ones wait (R-APP-60).
 */
export function runPackUpdates(ctx: UpdateContext, options: UpdateOptions = {}): UpdateReport {
  const report: UpdateReport = { done: [], labels: [], warnings: [], kept: [], refused: [], journal: [], summary: '' };
  // R-APP-60: every line is kept in the report too: the log of the application may open after the workspace.
  const log = (level: 'INFO' | 'WARN', message: string): void => {
    report.journal.push({ level, message });
    ctx.log?.(level, message);
  };
  const registry = updateRegistryProblem(ctx.pack);
  if (registry) {
    report.deferred = `wrong registry (${registry})`;
    log('WARN', `Pack updates not run: wrong registry (${registry})`);
    return report;
  }
  const readOnly = ctx.store.readOnly();
  const refusal = readOnly.on
    ? 'the workspace is read-only'
    : options.schemaCurrent === false ? 'the workspace schema is not the schema of this application' : '';
  const stored = ctx.store.getMeta<number>(META.packUpdateDone);
  const counter = options.fromZero ? 0 : typeof stored === 'number' ? stored : 0;
  const pending: PackUpdate[] = ctx.pack.updates.filter((update) => update.number > counter);
  if (pending.length === 0) return report;
  if (refusal) {
    report.deferred = refusal;
    log('INFO', `Pack updates left for the next opening: ${refusal}`);
    return report;
  }
  for (const update of pending) {
    // A system entry of the history: listed, undone from the panel only (§ 8 bis A).
    const fallback = `Pack update ${update.number}`;
    const gesture: GestureInfo = {
      label: ctx.name?.('gesture.packUpdate', fallback, { number: update.number, description: update.description }) ?? fallback,
      system: true,
    };
    const outcome = runUpdate(ctx, update, gesture);
    if (outcome.problem !== '') {
      const { problem } = outcome;
      report.failed = { number: update.number, problem };
      log('WARN', `Pack update ${update.number} (${update.description}) not done: ${problem.replace(/\.$/, '')}. ` +
        'It and the next ones wait for the next opening.');
      break;
    }
    const { labels, kept, left } = outcome as Extract<UpdateOutcome, { problem: '' }>;
    // The counter is committed after the rows: a cut between the two only replays the update.
    ctx.store.setMeta(META.packUpdateDone, Math.max(update.number, typeof stored === 'number' ? stored : 0));
    report.done.push(update.number);
    report.labels.push(...labels);
    report.kept.push(...kept);
    report.refused.push(...left);
    for (const line of left) log('WARN', `Pack update ${update.number}: ${line}`);
    for (const line of kept) log('INFO', `Pack update ${update.number}: ${line}`);
    log('INFO', `Pack update ${update.number} done (${update.description}): ` +
      (labels.length > 0 ? labels.join(', ') : 'nothing to do'));
  }
  report.warnings = report.labels.filter((label) => label.startsWith('WARNING'));
  report.summary = summaryOf(ctx, [...report.labels, ...report.kept]);
  return report;
}
