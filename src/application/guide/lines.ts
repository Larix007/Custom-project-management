// Quick creation of the lines of a project (F-SCH-28, F-CFG-31, R-CFG-40): the
// records of a referential that no living line uses yet are added to a
// project in ONE gesture, each as a line of the level the pack names.
import { ok, refused, type GestureInfo, type Rec, type Result } from '../../domain/model/records';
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
  if (!def) return refused({ code: 'UNKNOWN_ENTITY', entity: options.entity, message: `Unknown list: ${options.entity}.` });
  if (parentId === '' || subjectIds.length === 0) return refused({ code: 'SELECT_SOME', entity: options.entity, message: 'Select a project and at least one line first.' });
  const mine = new Set(living(services, options.entity).filter((line) => line[options.parent] === parentId).map((line) => line[options.subject]));
  const wanted = [...new Set(subjectIds)].filter((id) => !mine.has(id));
  if (wanted.length === 0) return ok({ created: [], skipped: subjectIds.length });
  const written = services.store.tryTx(gesture ?? { label: `New ${def.labelPlural ?? def.label}` }, (w) => wanted.map((id) => w.insert(options.entity, { ...values, [options.parent]: parentId, [options.subject]: id }).id));
  return written.ok ? ok({ created: written.value, skipped: subjectIds.length - wanted.length }) : written;
}
