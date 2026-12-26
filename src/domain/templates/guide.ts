// The sentences of the generation templates (port of Dom_GuideLevels and
// Dom_GuideTemplates): what a project follows, what it would receive, what
// "create for all projects" asks and reports. Pure: every sentence is a key
// the pack words (`say`), every count comes from the caller.
export type Say = (key: string, params?: Record<string, unknown>) => string;

export const GUIDE_FEATURE = 'templateGuide';
/** What a pack says of its generation templates: the one proposed to a project that follows none (C-CFG-19). */
export interface GuideOptions { proposedName?: string }
export const readGuideOptions = (raw: unknown): GuideOptions => ({ proposedName: typeof (raw as GuideOptions | undefined)?.proposedName === 'string' ? (raw as GuideOptions).proposedName!.trim() : undefined });

const plural = (say: Say, key: string, count: number, params: Record<string, unknown> = {}): string => say(`${key}.${count === 1 ? 'one' : 'many'}`, { ...params, count });

/** R-CFG-42: the cell of the template a project follows, else the one proposed, else none. */
export function templateCell(followed: string, proposed: string, say: Say): string {
  if (followed.trim() !== '') return followed.trim();
  return proposed.trim() !== '' ? say('templates.guide.proposed', { name: proposed.trim() }) : say('templates.guide.none');
}

/** R-CFG-42: the cell of what a project already holds. */
export const itemsCell = (count: number, say: Say): string => (count <= 0 ? say('templates.guide.toCreate') : say('templates.guide.created', { count }));

/** "1 activity, 2 tasks". */
export const countText = (items: number, subItems: number, say: Say): string => `${plural(say, 'templates.guide.items', items)}, ${plural(say, 'templates.guide.subItems', subItems)}`;

export interface Counts { items: number; subItems: number }
export interface PreviewLine { label: string; subset: string; closed: boolean; counts: Counts }
export interface Preview {
  project: string;
  template: string;
  proposed: boolean;
  root: Counts;
  /** Undefined when the project has no line yet. */
  lines: PreviewLine[];
}

/** R-CFG-42: what a project receives from its template, line by line. */
export function previewText(preview: Preview, say: Say): string {
  if (preview.template.trim() === '') return say('templates.guide.preview.noTemplate', { project: preview.project });
  const out = [say(preview.proposed ? 'templates.guide.preview.headingProposed' : 'templates.guide.preview.heading', { project: preview.project, template: preview.template })];
  out.push(say('templates.guide.preview.root', { counts: countText(preview.root.items, preview.root.subItems, say) }));
  if (preview.lines.length === 0) return [...out, say('templates.guide.preview.noLine')].join('\n');
  for (const line of preview.lines) {
    const counts = countText(line.counts.items, line.counts.subItems, say);
    let text: string;
    if (line.closed) text = (line.subset !== '' ? `${line.subset}: ` : '') + say('templates.guide.preview.closed');
    else if (line.subset === '') text = say('templates.guide.preview.common', { counts });
    else text = `${line.subset}: ${counts}`;
    out.push(`${line.label} \u00B7 ${text}`);
  }
  return out.join('\n');
}

/** R-CFG-42: the summary of one application. */
export function applySummary(project: string, template: string, givenNow: boolean, created: number, say: Say): string {
  const given = givenNow ? `${say('templates.guide.given', { project, template })}\n` : '';
  const body = created <= 0 ? say('templates.guide.summary.none', { project }) : plural(say, 'templates.guide.summary', created, { project, template });
  return `${given}${body} ${say('templates.guide.unchanged')}`;
}

/** R-CFG-42: "create for all" is offered from two open projects on (one: "create for <project>" does it). */
export const allEnabled = (projects: number): boolean => projects > 1;

export function allQuestion(projects: number, closed: number, say: Say): string {
  return say(`templates.guide.all.question.${projects === 1 ? 'one' : 'many'}${closed > 0 ? 'Open' : ''}`, { count: projects });
}

export function allDetails(untemplated: number, proposed: string, closed: number, say: Say): string {
  const out = [say('templates.guide.all.onlyMissing'), say('templates.guide.all.comesBack')];
  const projects = plural(say, 'templates.guide.projects', untemplated);
  if (untemplated > 0) out.push(proposed.trim() !== '' ? say('templates.guide.all.givenFirst', { template: proposed.trim(), projects }) : say('templates.guide.all.leftOut', { projects }));
  if (closed > 0) out.push(plural(say, 'templates.guide.all.closed', closed));
  out.push(say('templates.guide.all.named'), say('templates.guide.all.oneReport'));
  return out.join('\n');
}

export interface AllResult {
  project: string;
  done: boolean;
  created: number;
  template: string;
  givenNow: boolean;
  skipped: boolean;
  /** The reason of a refusal (its first line is reported). */
  message: string;
}

const firstLine = (text: string): string => text.split('\n')[0]!.trim();

/** C-CFG-51 (Dom_GuideTemplates.MAX_NAMED): the projects named in the summary of the step, then "...". */
export const MAX_NAMED_PROJECTS = 3;

/** Dom_GuideTemplates.JoinNames: the values joined by ", "; `limit` at most, then ", ...". */
export function joinNames(values: readonly string[], limit = MAX_NAMED_PROJECTS): string {
  const shown = values.slice(0, limit).map((value) => value.trim()).join(', ');
  return values.length > limit ? `${shown}, ...` : shown;
}

function totals(results: readonly AllResult[], named: boolean, say: Say): string {
  const projects = (count: number): string => plural(say, 'templates.guide.projects', count);
  const done = results.filter((result) => result.done);
  const created = done.filter((result) => result.created > 0);
  const skipped = done.filter((result) => result.created === 0 && result.skipped).length;
  const nothing = done.length - created.length - skipped;
  const refused = results.filter((result) => !result.done);
  const parts: string[] = [];
  if (created.length > 0) parts.push(say('templates.guide.totals.created', { items: plural(say, 'templates.guide.items', created.reduce((sum, result) => sum + result.created, 0)), projects: projects(created.length) }));
  if (nothing > 0) parts.push(say('templates.guide.totals.nothing', { projects: projects(nothing) }));
  if (skipped > 0) parts.push(say('templates.guide.totals.skipped', { projects: projects(skipped) }));
  if (refused.length > 0) parts.push(say('templates.guide.totals.refused', { projects: projects(refused.length) }) + (named ? ` (${joinNames(refused.map((result) => result.project))})` : ''));
  return parts.length === 0 ? say('templates.guide.totals.empty') : parts.join('; ');
}

function resultLine(result: AllResult, say: Say): string {
  let text: string;
  if (!result.done) text = say('templates.guide.result.refused', { reason: firstLine(result.message) });
  else {
    text = result.created > 0 ? say('templates.guide.result.created', { items: plural(say, 'templates.guide.items', result.created), template: result.template })
      : result.skipped ? say('templates.guide.result.nothingCreated') : say('templates.guide.result.nothingMissing');
    if (result.givenNow) text += ` ${say('templates.guide.result.given', { template: result.template })}`;
    if (result.skipped) text += ` ${say('templates.guide.result.skipped', { project: result.project })}`;
  }
  return `- ${result.project}: ${text}`;
}

/** R-CFG-42: the ONE report of "create for all": the totals first, then a line per project. */
export function allReport(results: readonly AllResult[], say: Say): string {
  const head = `${plural(say, 'templates.guide.projects', results.length)}: ${totals(results, false, say)}.`;
  const lines = results.map((result) => resultLine(result, say));
  return `${head}${lines.length > 0 ? `\n\n${lines.join('\n')}` : ''}\n\n${say('templates.guide.unchanged')}`;
}

/** The summary of the step, on one line: the refusals named. */
export const allSummary = (results: readonly AllResult[], say: Say): string =>
  `${say('templates.guide.all.summary', { count: results.length })}: ${totals(results, true, say)}. ${say('templates.guide.unchanged')}`;

/** R-CFG-30: the name proposed to a new template: a free "New …", or "<name> (copy)". */
export function proposedName(existing: readonly string[], base: string): string {
  const taken = new Set(existing.map((name) => name.trim().toLowerCase()));
  if (!taken.has(base.trim().toLowerCase())) return base.trim();
  for (let n = 2; ; n += 1) if (!taken.has(`${base.trim()} (${n})`.toLowerCase())) return `${base.trim()} (${n})`;
}
