// The setup assistant as DATA (feature "guide" of a pack): its steps, their
// order and conditions, the question a step asks, the list it shows, the
// commands it offers and the predicate that says a step is done. The engine
// knows no step: it walks what the pack declares (generic form of Dom_Guide —
// R-CFG-36, C-CFG-43).
import type { Condition } from '../model/schema';

/** A count of records, named by the pack and used by its predicates and sentences. */
export interface Metric {
  entity: string;
  where?: readonly Condition[];
  /** Only the records with at least one / without any living record of `entity` pointing to them through `field`. */
  with?: MetricLink;
  without?: MetricLink;
}
/** `by`: the field of the counted record the link holds (its id when absent: a reference). */
export interface MetricLink { entity: string; field: string; where?: readonly Condition[]; by?: string }

export type Predicate =
  /** A metric against a number: more than 0 by default. */
  | { metric: string; op?: 'gt' | 'gte' | 'eq' | 'ne' | 'lt' | 'lte'; value?: number }
  /** The answer given to a question of the guide. */
  | { answer: string; is: string }
  /** Something that happened in this session of the guide (an import ran). */
  | { flag: string }
  /** A step that was shown in this session. */
  | { visited: string }
  | { all: readonly Predicate[] }
  | { any: readonly Predicate[] }
  | { not: Predicate };

/** What the predicates are judged on: the counts read from the data and what the user did in the guide. */
export interface GuideFacts {
  metrics: Readonly<Record<string, number>>;
  answers: Readonly<Record<string, string>>;
  flags: readonly string[];
  visited: readonly string[];
}

export interface GuideJump { to: string; when?: Predicate }
export interface GuideChoice { value: string; label: string; detail?: string }
export interface GuideQuestion { key: string; choices: readonly GuideChoice[]; /** The answer when none was given. */ fallback?: string }

/** The list a step shows: the records of one entity on the shared grid, with Search and New / All. */
export interface GuideList {
  entity: string;
  /** Field keys shown, in order; those of the entity when absent. */
  columns?: readonly string[];
  /** Said when the entity holds no record at all. */
  empty?: string;
  /** Said instead of `empty`, the first whose condition holds: what is missing first (a project, a part). */
  emptyWhen?: readonly GuideSentence[];
  /** One record, in the sentences of the filter ("project"). */
  noun?: string;
  nounPlural?: string;
  /**
   * R-CFG-45: the list is derived by a feature from its records (`plugins.listSources`, by name) instead of being the
   * records of `entity` themselves: several lines for one record (the files imported for a project), each naming a
   * part of it. `entity` stays what the lines are about: the commands of the step receive those records.
   */
  source?: string;
  sourceArgs?: Readonly<Record<string, unknown>>;
}

/** A button of a step: a command of the application, run with the selection of the list. */
export interface GuideAction {
  id: string;
  label: string;
  command: string;
  args?: Readonly<Record<string, unknown>>;
  /** The command acts on the lines selected in the list of the step: said when none is. */
  selectFirst?: string;
  /**
   * R-CFG-45: the command acts on the part a line of a derived list names (the file of the line): greyed with
   * `note` while the line selected names none, `selectFirst` said when it is asked all the same.
   */
  part?: { selectFirst: string; note?: string };
  /** True when the command writes: greyed on a read-only workspace (R-CFG-37). */
  writes?: boolean;
  /** Raised once the command ran (an import that changes the caption of Next). */
  flag?: string;
  /** The command leaves the guide (it opens a screen). */
  closes?: boolean;
  note?: string;
}

export interface GuideStep {
  id: string;
  /** Its short name: "Projects" in "Next: Projects >". */
  name: string;
  stage: string;
  title: string;
  text?: string;
  /** Numbered or bulleted lines under the text. */
  items?: readonly string[];
  help?: string;
  optional?: boolean;
  /** The values the user must give at this step (shown as "Required: …"). */
  required?: readonly string[];
  ask?: GuideQuestion;
  list?: GuideList;
  /** R-CFG-40: opening the step creates the lines of the only project from the records typed since the guide opened (`lines` of the pack), once. */
  auto?: 'lines';
  actions?: readonly GuideAction[];
  /** True when the data says the step is done; a step without one is done once shown. */
  done?: Predicate;
  /** Where Next and Back lead: the first jump whose condition holds; none = no button. */
  next?: readonly GuideJump[];
  back?: readonly GuideJump[];
  /** The caption of Next when it is not "Next: <step> >": the first whose condition holds. */
  nextCaption?: readonly { text: string; when?: Predicate }[];
  closeCaption?: string;
  /** Sentences of the last step: a summary and what is left, each shown when its metric is not 0. */
  summary?: readonly GuideSentence[];
  remaining?: readonly GuideSentence[];
  remainingHeading?: string;
}

/** A sentence with {name} placeholders filled from the metrics; shown when `when` holds (always when absent). */
export interface GuideSentence { text: string; when?: Predicate }

export interface GuideOptions {
  /** The caption of the window. */
  title: string;
  stages: readonly { id: string; label: string }[];
  steps: readonly GuideStep[];
  /** The step the guide opens on: the first jump whose condition holds. */
  first: readonly GuideJump[];
  /** The step "start again" goes back to (the answers are kept). */
  again?: { step: string; label: string };
  metrics?: Readonly<Record<string, Metric>>;
  /** Asked before the guide opens by itself on an empty workspace. */
  startQuestion?: string;
}

export const GUIDE_FEATURE = 'guide';
export const NO_STEP = '';

export const EMPTY_FACTS: GuideFacts = { metrics: {}, answers: {}, flags: [], visited: [] };

export function holds(predicate: Predicate | undefined, facts: GuideFacts): boolean {
  if (!predicate) return true;
  if ('all' in predicate) return predicate.all.every((part) => holds(part, facts));
  if ('any' in predicate) return predicate.any.some((part) => holds(part, facts));
  if ('not' in predicate) return !holds(predicate.not, facts);
  if ('flag' in predicate) return facts.flags.includes(predicate.flag);
  if ('visited' in predicate) return facts.visited.includes(predicate.visited);
  if ('answer' in predicate) return (facts.answers[predicate.answer] ?? '') === predicate.is;
  const count = facts.metrics[predicate.metric] ?? 0;
  const value = predicate.value ?? 0;
  switch (predicate.op ?? 'gt') {
    case 'gt': return count > value;
    case 'gte': return count >= value;
    case 'eq': return count === value;
    case 'ne': return count !== value;
    case 'lt': return count < value;
    case 'lte': return count <= value;
  }
}

const jump = (jumps: readonly GuideJump[] | undefined, facts: GuideFacts): string => jumps?.find((candidate) => holds(candidate.when, facts))?.to ?? NO_STEP;

export const stepOf = (guide: GuideOptions, id: string): GuideStep | undefined => guide.steps.find((step) => step.id === id);

/** The answers with the fallback of every question nobody answered yet. */
export function answersOf(guide: GuideOptions, given: Readonly<Record<string, string>>): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const step of guide.steps) if (step.ask?.fallback !== undefined) answers[step.ask.key] = step.ask.fallback;
  return { ...answers, ...given };
}

export function firstStep(guide: GuideOptions, facts: GuideFacts): string {
  return jump(guide.first, facts) || (guide.steps[0]?.id ?? NO_STEP);
}

export function nextStep(guide: GuideOptions, stepId: string, facts: GuideFacts): string {
  return jump(stepOf(guide, stepId)?.next, facts);
}

export function backStep(guide: GuideOptions, stepId: string, facts: GuideFacts): string {
  return jump(stepOf(guide, stepId)?.back, facts);
}

/** The engine captions a pack may reword (keys of the dictionaries). */
export interface GuideCaptions { nextTo: string; back: string; close: string }

/** "Next: Parts >", or the caption the step gives for the present facts; empty when the step has no Next. */
export function nextCaption(guide: GuideOptions, stepId: string, facts: GuideFacts, captions: Pick<GuideCaptions, 'nextTo'>): string {
  const step = stepOf(guide, stepId);
  const target = stepOf(guide, nextStep(guide, stepId, facts));
  if (!step || !target) return '';
  const own = step.nextCaption?.find((candidate) => holds(candidate.when, facts))?.text ?? captions.nextTo;
  return own.split('{step}').join(target.name);
}

export function backCaption(guide: GuideOptions, stepId: string, facts: GuideFacts, captions: Pick<GuideCaptions, 'back'>): string {
  return backStep(guide, stepId, facts) === NO_STEP ? '' : captions.back;
}

export function closeCaption(guide: GuideOptions, stepId: string, captions: Pick<GuideCaptions, 'close'>): string {
  return stepOf(guide, stepId)?.closeCaption ?? captions.close;
}

/** The position of the stage of a step in the ribbon (0 for an unknown step). */
export function stageOf(guide: GuideOptions, stepId: string): number {
  const stage = stepOf(guide, stepId)?.stage;
  return Math.max(0, guide.stages.findIndex((candidate) => candidate.id === stage));
}

/** A sentence of the pack with its {metric} placeholders filled. */
export function fillSentence(text: string, facts: GuideFacts, extra: Readonly<Record<string, unknown>> = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in extra ? String(extra[name]) : name in facts.metrics ? String(facts.metrics[name]) : whole));
}

/** The lines shown of a list of sentences: those whose condition holds, numbered when asked. */
export function sentences(list: readonly GuideSentence[] | undefined, facts: GuideFacts, numbered = false): string[] {
  const shown = (list ?? []).filter((sentence) => holds(sentence.when, facts)).map((sentence) => fillSentence(sentence.text, facts));
  return numbered ? shown.map((line, index) => `${index + 1}. ${line}`) : shown;
}

/** What the list of a step says while its entity holds nothing. */
export const emptyText = (list: GuideList, facts: GuideFacts): string | undefined => sentences(list.emptyWhen, facts)[0] ?? list.empty;

export type StepState = 'done' | 'todo' | 'skipped';
export interface StepProgress { id: string; name: string; optional: boolean; state: StepState }
export interface GuideProgress { steps: StepProgress[]; done: number; total: number; /** The first step still to do, if any. */ current: string; complete: boolean }

/**
 * Where the setup stands, from the data alone: a step that declares `done` is
 * judged on it; one the user skipped counts as dealt with; the steps without a
 * predicate (a welcome page, a question) do not count.
 */
export function progressOf(guide: GuideOptions, facts: GuideFacts, skipped: readonly string[] = []): GuideProgress {
  const steps: StepProgress[] = guide.steps.filter((step) => step.done !== undefined).map((step) => ({
    id: step.id, name: step.name, optional: step.optional === true,
    state: holds(step.done, facts) ? 'done' : skipped.includes(step.id) ? 'skipped' : 'todo',
  }));
  const done = steps.filter((step) => step.state !== 'todo').length;
  const current = steps.find((step) => step.state === 'todo')?.id ?? NO_STEP;
  return { steps, done, total: steps.length, current, complete: steps.every((step) => step.state !== 'todo' || step.optional) };
}

/** GUIDE-WIDGET-PERCENT: the share of the steps dealt with, from 0 to 100 (a guide without a step to judge is done). */
export function progressPercent(progress: Pick<GuideProgress, 'done' | 'total'>): number {
  return progress.total <= 0 ? 100 : Math.max(0, Math.min(100, (progress.done / progress.total) * 100));
}
