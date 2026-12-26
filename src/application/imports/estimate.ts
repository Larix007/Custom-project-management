// The use cases of a structured import: the specs a pack delivers, a file
// read into the content of its sheet, the session of its steps, a folder
// opened again without its file, a type created from a column, the report.
// The writing itself is `commitEstimate` (F-IMP-04, F-IMP-05, F-IMP-13,
// R-IMP-52, R-IMP-53).
import { columnCostCategory } from '../../domain/imports';
import { keyOfColumn, labelOfColumn, type EstimateContent, type EstimateSheet } from '../../domain/imports/estimate-content';
import { hasPartRows, mappedId } from '../../domain/imports/estimate-general';
import { readEstimate } from '../../domain/imports/estimate-reader';
import { freeTypeName, seedCategory, seedLevel, seedStage, seedTypeName } from '../../domain/imports/estimate-seed';
import { EstimateSession } from '../../domain/imports/estimate-session';
import type { EstimateImportSpec } from '../../domain/imports/estimate-spec';
import { rebuildEstimate, unchangedText } from '../../domain/imports/estimate-stored';
import type { SourceCell } from '../../domain/imports/cells';
import { ok, refused, type Rec, type Result } from '../../domain/model/records';
import { today } from '../../domain/util/dates';
import { clean } from '../../domain/util/text';
import { refusalText } from '../i18n/i18n';
import type { FileGateway } from '../ports/files';
import type { KernelServices } from '../ports/services';
import type { ImportSource, Plugins } from '../plugins/plugins';
import type { EstimateOutcome } from './estimate-commit';
import { estimateSetup, EstimateWorld, type EstimateServices } from './estimate-world';

type Config = Pick<KernelServices, 'config'>['config'];

/** The structured imports the pack delivers. */
export const estimateSpecs = (config: Config): EstimateImportSpec[] => config.feature<{ estimates?: EstimateImportSpec[] }>('imports')?.estimates ?? [];
export const estimateSpec = (config: Config, id: string): EstimateImportSpec | undefined => estimateSpecs(config).find((spec) => spec.id === id);

/** R-IMP-25, R-IMP-26: reads a workbook and finds the sheet laid out as the spec says; the refusal says what is missing. */
export function readEstimateSource(plugins: Pick<Plugins, 'importReaders'>, services: Pick<KernelServices, 'i18n'>, spec: EstimateImportSpec, source: ImportSource): Result<EstimateContent> {
  const setup = estimateSetup(services, spec);
  const reader = plugins.importReaders.get('xlsx');
  if (!reader || !source.bytes) return refused({ code: 'EST_NOT_WORKBOOK', message: setup.say('EST_NOT_WORKBOOK', { file: source.fileName }) });
  const read = reader(source, { id: spec.id, label: spec.label, format: 'xlsx', tables: [] });
  if (!read.ok) return read;
  const sheets: EstimateSheet[] = read.value.map((table) => ({ name: table.name, rows: table.rows as SourceCell[][], layout: table.layout }));
  const reading = readEstimate(sheets, source.fileName, setup);
  return reading.ok ? ok(reading.content) : refused({ code: 'EST_UNREADABLE', message: reading.problem });
}

/** The session of the steps of an import, on a content read from a file. */
export function startEstimate(services: EstimateServices, spec: EstimateImportSpec, content: EstimateContent): Result<EstimateSession> {
  const world = new EstimateWorld(services, spec);
  const projects = world.projects();
  if (projects.length === 0) return refused({ code: 'EST_NO_PROJECT', message: world.say('EST_NO_PROJECT') });
  return ok(new EstimateSession(content, world, estimateSetup(services, spec), { project: projects.length === 1 ? projects[0]!.number : '' }));
}

/** The projects a session may choose. */
export const estimateProjects = (services: EstimateServices, spec: EstimateImportSpec): Array<{ number: string; label: string }> => new EstimateWorld(services, spec).projects();

/** The folders that can be opened again: per living project, each folder with its rows. */
export function storedFolders(services: EstimateServices, spec: EstimateImportSpec): Array<{ project: string; folder: string; rows: number }> {
  const world = new EstimateWorld(services, spec);
  return world.projects().flatMap((project) => world.folders(project.number).map((folder) => ({ project: project.number, folder: folder.folder, rows: folder.rows })));
}

/** R-IMP-53, F-IMP-13: a folder imported earlier, rebuilt from its rows: the same steps, its project imposed, only its rows change. */
export function reopenEstimate(services: EstimateServices, spec: EstimateImportSpec, project: string, folder: string): Result<EstimateSession> {
  const world = new EstimateWorld(services, spec);
  const setup = estimateSetup(services, spec);
  const problem = world.projectProblem(project);
  if (problem !== '') return refused({ code: 'EST_PROJECT', message: problem });
  const planWorld = world.planWorld(project, folder);
  const rebuilt = rebuildEstimate(project, folder, planWorld.folderRows, world.catalog(), world.savedMappings(), planWorld, setup);
  if (!rebuilt.ok) return refused({ code: 'EST_STORED', message: rebuilt.problem });
  const { content, mappings, sources } = rebuilt.estimate;
  return ok(new EstimateSession(content, world, setup, { project: clean(world.projectRecord(project)?.[spec.model.project.number]) || project, imposed: true, mappings, sources }));
}

/** What is said when a folder opened again changes nothing: nothing was written. */
export function unchangedMessage(session: EstimateSession): string {
  return unchangedText(session.content.storedFolder || session.content.fileName, session.changedColumns(), session.catalogChanged, session.setup.say);
}

/**
 * R-IMP-52, C-IMP-27 (Dom_EceTypeSeed, Imp_Ece.TypeSeedOfColumn): the values a type created from a column of the file starts
 * with - its name, a free one when taken; its level; its expense category; its stage. `projectStep`: a step of the project,
 * chosen for the rows without part of the column. Refused when the column is not one of the file, or the spec seeds nothing.
 */
export function typeSeedOfColumn(services: EstimateServices, spec: EstimateImportSpec, session: EstimateSession, columnKey: string, projectStep = false): Result<{ name: string; values: Record<string, unknown> }> {
  const say = session.setup.say;
  const seed = spec.seed;
  const column = session.content.columns.find((candidate) => keyOfColumn(candidate) === columnKey);
  if (!column || !seed) return refused({ code: 'EST_NO_COLUMN_SELECTED', message: say('EST_NO_COLUMN_SELECTED') });
  const t = spec.model.type;
  const types = services.store.table(t.entity).all();
  const base = seedTypeName(column.type, column.category, column.generated);
  const name = freeTypeName(base, types.map((rec) => clean(rec[t.name])), projectStep, seed);
  const level = projectStep ? 'project' : seedLevel(column.kind, hasPartRows(session.content, column));
  const category = seedCategory(column.category, columnCostCategory(column.category, spec.layout), seed);
  const values: Record<string, unknown> = { [t.name]: name, [t.level]: level === 'project' ? t.projectLevel : t.partLevel ?? null };
  if (t.active) values[t.active] = true;
  if (t.category && category !== '') values[t.category] = category;
  if (t.stage && t.stageEntity && t.stageName) {
    const stage = seedStage(category, services.store.table(t.stageEntity).all().map((rec) => ({ id: rec.id, name: clean(rec[t.stageName!]) })), seed);
    if (stage !== seed.noStage && services.store.table(t.stageEntity).get(stage)) values[t.stage] = stage;
  }
  return ok({ name, values });
}

/**
 * F-IMP-07 (Imp_EceSource.NewTypeForColumn): a type saved from the form the import opened, filled in from a column, is mapped
 * to that column when it is active; an inactive one is not offered and the column keeps its mapping - the note says so.
 * `projectStep`: the type answers the project step of the column instead. Returns the note of the screen ('' none).
 */
export function adoptCreatedType(spec: EstimateImportSpec, session: EstimateSession, columnKey: string, type: Rec, projectStep = false): string {
  const t = spec.model.type;
  session.catalogChanged = true;
  if (!session.workspace.catalog().names.has(type.id)) { session.show(); return session.setup.say('EST_WIZ_NEW_TYPE_INACTIVE'); }
  if (projectStep) session.setAnswer('steps', columnKey, clean(type[t.name]));
  else session.setMapping(columnKey, type.id);
  session.show();
  return '';
}

/**
 * F-IMP-07 (Imp_EceSource.EditTypeOfColumn): after the form of the type a column is mapped to was saved from the import. A
 * type inactive now is no longer offered: the columns mapped to it are no longer mapped, and the note counts them.
 */
export function afterTypeEdited(session: EstimateSession, typeId: string): string {
  session.catalogChanged = true;
  if (session.workspace.catalog().names.has(typeId)) { session.show(); return ''; }
  const cleared = session.clearMappingsTo(typeId);
  session.show();
  return session.setup.say('EST_WIZ_EDIT_INACTIVE', { count: cleared });
}

/**
 * R-IMP-52, C-IMP-27: a type created from a column of the file with its starting values as they are, then mapped to it (the
 * form is not shown: a caller without screen). The type stays in the catalogue whatever becomes of the import.
 */
export function createTypeFromColumn(services: EstimateServices, spec: EstimateImportSpec, session: EstimateSession, columnKey: string, projectStep = false): Result<{ id: string; name: string }> {
  const say = session.setup.say;
  const seeded = typeSeedOfColumn(services, spec, session, columnKey, projectStep);
  if (!seeded.ok) return seeded;
  const { name, values } = seeded.value;
  const t = spec.model.type;
  const written = services.store.tryTx({ label: say('EST_GESTURE_NEW_TYPE', { name }) }, (w) => w.insert(t.entity, values).id);
  if (!written.ok) return refused({ ...written.refusal, message: refusalText(services.i18n, written.refusal) });
  session.catalogChanged = true;
  if (projectStep) session.setAnswer('steps', columnKey, name);
  else session.setMapping(columnKey, written.value);
  session.show();
  return ok({ id: written.value, name });
}

/** "Category / Type -> Type name [saved]": the mappings as the first screen copies them. */
export function mappingLines(session: EstimateSession): string[] {
  const catalog = session.workspace.catalog();
  return session.content.columns.map((column) => {
    const id = mappedId(column, session.mappings, catalog);
    const state = session.sources[keyOfColumn(column)] ?? '';
    return `${labelOfColumn(column)} -> ${id === '' ? session.setup.say('EST_WIZ_DO_NOT_MAP') : catalog.names.get(id)}${state === '' ? '' : ` [${session.setup.say(`EST_WIZ_STATE_${state.toUpperCase()}`)}]`}`;
  });
}

/** The report as a text file: its title, then the log. */
export const estimateReportText = (outcome: Pick<EstimateOutcome, 'title' | 'report'>): string => `${outcome.title}\n\n${outcome.report}`;

export function exportEstimateReport(files: Pick<FileGateway, 'saveText'>, services: Pick<KernelServices, 'clock'>, spec: EstimateImportSpec, outcome: Pick<EstimateOutcome, 'title' | 'report'>): string {
  const fileName = `import-${spec.id}-${today(services.clock)}.txt`;
  files.saveText(fileName, estimateReportText(outcome), 'text/plain');
  return fileName;
}
