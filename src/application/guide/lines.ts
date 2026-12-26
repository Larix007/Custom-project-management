// Quick creation of the lines of a project (F-SCH-28, F-CFG-31, R-CFG-40): the
// records of a referential that no living line uses yet are added to a
// project in ONE gesture, each as a line of the level the pack names.
import { ok, refused, type GestureInfo, type Rec, type Result } from '../../domain/model/records';
import { autoParent, autoSubjects, pairKey } from '../../domain/guide/auto-lines';
import { recordTitle } from '../../domain/records/policy';
import type { GuideServices } from './context';

/** What the pack says of the quick creation (feature "guide", key `lines`). */
export interface LineOptions {
  /** The entity of the lines, and its fields naming the project and the subject of a line. */
  entity: string;
  parent: string;
  subject: string;
  /** Statuses of a line that is closed: it receives nothing (C-CFG-48). */
  closedStatuses?: readonly string[];
  status?: string;
}

const living = (services: GuideServices, entity: string): Rec[] => services.store.table(entity).all().filter((rec) => !services.store.isHidden(entity, rec.id));

/** The subjects no living line of a living project uses, in the order of their list (Dom_GuideLevels.PartsInNoProject). */
export function freeSubjects(services: GuideServices, options: LineOptions): { id: string; title: string }[] {
  const lineDef = services.store.entityDef(options.entity);
  const subjectEntity = lineDef?.fields.find((field) => field.key === options.subject)?.ref;
  const subjectDef = subjectEntity ? services.store.entityDef(subjectEntity) : undefined;
  if (!lineDef || !subjectDef) return [];
  const used = new Set(living(services, options.entity).map((line) => line[options.subject]));
  return living(services, subjectDef.key).filter((rec) => !used.has(rec.id)).map((rec) => ({ id: rec.id, title: recordTitle(subjectDef, rec, services.store) }));
}

/** True for a line whose status closes it: nothing is created on it. */
export function isClosedLine(options: LineOptions, line: Rec): boolean {
  const status = options.status ? String(line[options.status] ?? '').trim().toUpperCase() : '';
  return status !== '' && (options.closedStatuses ?? []).some((closed) => closed.toUpperCase() === status);
}

export interface LinesOutcome { created: string[]; skipped: number }

/** One line per subject in the project; a subject the project already has is skipped. */
export function createLines(services: GuideServices, options: LineOptions, parentId: string, subjectIds: readonly string[], values: Record<string, unknown> = {}, gesture?: GestureInfo): Result<LinesOutcome> {
  const def = services.store.entityDef(options.entity);
  if (!def) return refused({ code: 'UNKNOWN_ENTITY', entity: options.entity, message: `Unknown list: ${options.entity}.`, params: { entity: options.entity } });
  if (parentId === '' || subjectIds.length === 0) return refused({ code: 'SELECT_SOME', entity: options.entity, message: 'Select a project and at least one line first.' });
  const mine = new Set(living(services, options.entity).filter((line) => line[options.parent] === parentId).map((line) => line[options.subject]));
  const wanted = [...new Set(subjectIds)].filter((id) => !mine.has(id));
  if (wanted.length === 0) return ok({ created: [], skipped: subjectIds.length });
  const written = services.store.tryTx(gesture ?? { label: `New ${def.labelPlural ?? def.label}` }, (w) => wanted.map((id) => w.insert(options.entity, { ...values, [options.parent]: parentId, [options.subject]: id }).id));
  return written.ok ? ok({ created: written.value, skipped: subjectIds.length - wanted.length }) : written;
}

/** What an opening of the guide knows: the ids each list held when it opened, and the lines it already gave. */
export interface LineSession { baseline: Readonly<Record<string, readonly string[]>>; tried: readonly string[] }
export interface AutoLines { parentId: string; subjects: string[]; tried: string[] }

/** R-CFG-40 (Set_GuideLevels.AutoCreate): what the step would create by itself; undefined when nothing is. */
export function plannedLines(services: GuideServices, options: LineOptions, session: LineSession): AutoLines | undefined {
  if (services.store.readOnly().on) return undefined;
  const fields = services.store.entityDef(options.entity)?.fields ?? [];
  const parentEntity = fields.find((field) => field.key === options.parent)?.ref;
  const subjectEntity = fields.find((field) => field.key === options.subject)?.ref;
  if (!parentEntity || !subjectEntity) return undefined;
  const isNew = (entity: string) => (id: string): boolean => session.baseline[entity] !== undefined && !session.baseline[entity]!.includes(id);
  const parentId = autoParent(living(services, parentEntity).map((rec) => rec.id), isNew(parentEntity));
  if (parentId === '') return undefined;
  const subjects = autoSubjects(freeSubjects(services, options).map((row) => row.id), isNew(subjectEntity), parentId, session.tried);
  return subjects.length === 0 ? undefined : { parentId, subjects, tried: [...session.tried, ...subjects.map((id) => pairKey(parentId, id))] };
}
