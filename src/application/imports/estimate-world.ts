// The workspace as a structured import reads it, by the model its pack
// describes: the catalogue of types, the rules remembered, the parts and
// levels of a project, the rows of its folders, where the attribute values
// go. Reads only; every call reads what is true now (F-IMP-04, R-IMP-32,
// R-IMP-33, R-IMP-39).
import { isDeleted } from '../../domain/data/deleted';
import { columnKey, countsInEstimate, ENGINE_MESSAGES, sayWith, type Say } from '../../domain/imports';
import type { EstimateSetup } from '../../domain/imports/estimate-content';
import { activityKey, entryCost, entryCostCategory, folderKey, newEntry, type EstimateEntry } from '../../domain/imports/estimate-entries';
import type { ProjectParts, TypeCatalog } from '../../domain/imports/estimate-general';
import type { InfoRecord, InfoWorld } from '../../domain/imports/estimate-info';
import { ESTIMATE_MESSAGES } from '../../domain/imports/estimate-messages';
import type { PlanWorld, WorldLevel } from '../../domain/imports/estimate-plan';
import type { EstimateWorkspace, FolderInfo } from '../../domain/imports/estimate-session';
import type { EstimateImportSpec } from '../../domain/imports/estimate-spec';
import type { Reader } from '../../domain/model/reading';
import type { Rec } from '../../domain/model/records';
import { fromCents } from '../../domain/util/money';
import { nounOf } from '../../domain/records';
import { clean, fillTemplate, normalizeCode } from '../../domain/util/text';
import type { KernelServices } from '../ports/services';

export type EstimateServices = Pick<KernelServices, 'store' | 'lists' | 'i18n' | 'clock' | 'config'>;

/**
 * The nouns the sentences of the engine take from the model (architecture § 4: no noun of a pack in the engine):
 * `{partNoun}` and `{itemNoun}` are the labels of the entities the spec names, `{costField}` the label of the
 * field the estimate feeds; each also comes plural (`{partsNoun}`) and capitalised (`{PartNoun}`).
 */
export function estimateNouns(config: KernelServices['config'] | undefined, spec: Partial<Pick<EstimateImportSpec, 'model'>>): Record<string, string> {
  const model = spec.model;
  const part = model ? config?.entity(model.level.partEntity) : undefined;
  const item = model ? config?.entity(model.item.entity) : undefined;
  const cost = model && item ? item.fields.find((field) => field.key === model.item.cost)?.label : undefined;
  const lower = (label: string | undefined, fallback: string): string => (label && label.trim() !== '' ? nounOf(label) : fallback);
  const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
  const nouns: Record<string, string> = {
    partNoun: lower(part?.label, 'row'), partsNoun: lower(part?.labelPlural, 'rows'),
    itemNoun: lower(item?.label, 'item'), itemsNoun: lower(item?.labelPlural, 'items'), costField: cost ?? 'cost',
  };
  for (const [key, text] of Object.entries({ ...nouns })) nouns[upper(key)] = upper(text);
  return nouns;
}

/** The sentences of an estimate: the words of the pack, else the language of the interface, else the English table of the engine. */
export function estimateSay(services: Pick<KernelServices, 'i18n'> & Partial<Pick<KernelServices, 'config'>>, spec: Pick<EstimateImportSpec, 'messages'> & Partial<Pick<EstimateImportSpec, 'model'>>): Say {
  const nouns = estimateNouns(services.config, spec);
  return sayWith(spec.messages, (code, given) => {
    const params = { ...nouns, ...given };
    const text = services.i18n.t(`imports.msg.${code}`, params);
    return text === `imports.msg.${code}` ? fillTemplate(ESTIMATE_MESSAGES[code] ?? ENGINE_MESSAGES[code] ?? code, params) : text;
  });
}

export const estimateSetup = (services: Pick<KernelServices, 'i18n'> & Partial<Pick<KernelServices, 'config'>>, spec: EstimateImportSpec): EstimateSetup =>
  ({ layout: spec.layout, attributes: spec.attributes, say: estimateSay(services, spec), generatedPrefix: spec.generatedPrefix });

const numberOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** What the model of a spec reads in a store. */
export class EstimateWorld implements EstimateWorkspace {
  readonly say: Say;
  constructor(readonly services: EstimateServices, readonly spec: EstimateImportSpec, readonly reader: Reader = services.store) {
    this.say = estimateSay(services, spec);
  }

  private get model() { return this.spec.model; }
  private all(entity: string, deleted = false): Rec[] { return this.reader.table(entity).all({ includeDeleted: deleted }); }
  private gone(entity: string, rec: Rec): boolean { return isDeleted(rec) || this.reader.isHidden(entity, rec.id); }

  projectRecord(number: string, deleted = false): Rec | undefined {
    const wanted = normalizeCode(number);
    if (wanted === '') return undefined;
    const { entity, number: field } = this.model.project;
    const found = this.all(entity, true).filter((rec) => normalizeCode(rec[field]) === wanted);
    return found.find((rec) => !this.gone(entity, rec)) ?? (deleted ? found[0] : undefined);
  }

  /** The living projects an estimate may go to: number and label, in table order. */
  projects(): Array<{ number: string; label: string }> {
    const { entity, number, name } = this.model.project;
    return this.all(entity).filter((rec) => !this.gone(entity, rec) && clean(rec[number]) !== '')
      .map((rec) => ({ number: clean(rec[number]), label: name && clean(rec[name]) !== '' ? `${clean(rec[number])} - ${clean(rec[name])}` : clean(rec[number]) }));
  }

  private deletedPhrase(rec: Rec): string {
    const on = clean(rec._deletedOn).slice(0, 10);
    const by = clean(rec._deletedBy);
    return this.say('DELETED_WORD') + (on !== '' ? this.say('DELETED_ON', { day: on }) : '') + (by !== '' ? this.say('DELETED_BY', { user: by }) : '');
  }

  projectProblem(project: string): string {
    const rec = this.projectRecord(project, true);
    if (!rec) return this.say('EST_PROJECT_UNKNOWN', { project: project.trim() });
    return this.gone(this.model.project.entity, rec) ? this.say('EST_PROJECT_DELETED', { project: project.trim(), phrase: this.deletedPhrase(rec) }) : '';
  }

  catalog(): TypeCatalog {
    const { entity, name, active, level, projectLevel } = this.model.type;
    const names = new Map<string, string>();
    const project = new Set<string>();
    for (const rec of this.all(entity)) {
      if (clean(rec[level]).toUpperCase() === projectLevel.toUpperCase()) project.add(rec.id);
      if (clean(rec[name]) !== '' && (active === undefined || rec[active] !== false)) names.set(rec.id, clean(rec[name]));
    }
    return { names, projectLevel: project };
  }

  /** The name of a type, active or not. */
  typeName(id: unknown): string {
    const rec = clean(id) === '' ? undefined : this.reader.table(this.model.type.entity).get(clean(id));
    return rec ? clean(rec[this.model.type.name]) : '';
  }

  savedMappings(): Record<string, string> {
    const memory = this.model.memory;
    const saved: Record<string, string> = {};
    if (!memory) return saved;
    for (const rec of this.all(memory.entity)) {
      const key = columnKey(clean(rec[memory.category]), clean(rec[memory.type]));
      if (!(key in saved)) saved[key] = clean(rec[memory.target]);
    }
    return saved;
  }

  partNumberOf(level: Rec): string {
    const { part, partEntity, partNumber } = this.model.level;
    const rec = this.reader.table(partEntity).get(clean(level[part]));
    return rec ? clean(rec[partNumber]) : '';
  }

  isClosing(level: Rec): boolean {
    const { entity, status } = this.model.level;
    const list = this.reader.entityDef(entity)?.fields.find((field) => field.key === status)?.list;
    return list !== undefined && this.services.lists.hasRole(list, level[status], 'closed');
  }

  /** The levels of a project, deleted ones included, in table order. */
  levelRecords(project: string): Rec[] {
    const rec = this.projectRecord(project, true);
    return rec ? this.reader.table(this.model.level.entity).find(this.model.level.project, rec.id, { includeDeleted: true }) : [];
  }

  levels(project: string): Array<WorldLevel & { id: string }> {
    const { entity, status } = this.model.level;
    return this.levelRecords(project).map((level) => {
      const deleted = this.gone(entity, level);
      return { id: level.id, part: this.partNumberOf(level), status: clean(level[status]), closing: this.isClosing(level), deleted, deletedPhrase: deleted ? this.deletedPhrase(level) : '' };
    });
  }

  parts(project: string): ProjectParts {
    const parts: ProjectParts = { known: new Set(), living: new Set(), available: new Map() };
    for (const level of this.levels(project)) {
      const key = normalizeCode(level.part);
      if (key === '') continue;
      parts.known.add(key);
      if (level.deleted) continue;
      parts.living.add(key);
      if (!level.closing && !parts.available.has(key)) parts.available.set(key, level.part);
    }
    return parts;
  }

  /** A row of the store as the rules read it (amounts in currency units). */
  entryOf(rec: Rec, projectNumber: string): EstimateEntry {
    const e = this.model.entry;
    const moneyKind = this.reader.entityDef(e.entity)?.fields.find((field) => field.key === e.value)?.kind === 'money';
    const value = numberOrNull(rec[e.value]);
    return newEntry({
      project: projectNumber, part: clean(rec[e.part]), category: clean(rec[e.category]), type: clean(rec[e.type]), activity: clean(rec[e.activity]),
      workCategory: clean(rec[e.workCategory]), workType: clean(rec[e.workType]), hours: numberOrNull(rec[e.hours]), rate: numberOrNull(rec[e.rate]),
      value: value === null ? null : moneyKind ? fromCents(value) : value, sourceFile: clean(rec[e.sourceFile]), importedOn: clean(rec[e.importedOn]),
      activityId: clean(rec[e.item]), folder: clean(rec[e.folder]) || clean(rec[e.sourceFile]), scope: clean(rec[e.scope]), cost: clean(rec[e.cost]), id: rec.id,
    });
  }

  /** Every row of a project, in table order. */
  entries(project: string): EstimateEntry[] {
    const rec = this.projectRecord(project, true);
    if (!rec) return [];
    const number = clean(rec[this.model.project.number]);
    return this.reader.table(this.model.entry.entity).find(this.model.entry.project, rec.id).map((row) => this.entryOf(row, number));
  }

  folders(project: string): FolderInfo[] {
    const folders = new Map<string, FolderInfo>();
    for (const entry of this.entries(project)) {
      const key = folderKey(entry.folder);
      if (!folders.has(key)) folders.set(key, { folder: entry.folder, rows: 0, cost: 0, imported: '' });
      const info = folders.get(key)!;
      info.rows += 1;
      if (entry.importedOn > (info.imported ?? '')) info.imported = entry.importedOn;
      if (countsInEstimate(entryCostCategory(entry, this.spec.layout), this.spec.layout)) info.cost += entryCost(entry, this.spec.layout);
    }
    return [...folders.values()];
  }

  /** The items of a project that receive estimates, deleted ones included, each with its key (project, part, type name). */
  items(project: string): Array<{ rec: Rec; key: string; part: string; typeName: string; deleted: boolean }> {
    const rec = this.projectRecord(project, true);
    if (!rec) return [];
    const { entity, project: projectField, level, type } = this.model.item;
    const number = clean(rec[this.model.project.number]);
    return this.reader.table(entity).find(projectField, rec.id, { includeDeleted: true }).map((item) => {
      const owner = clean(item[level]) === '' ? undefined : this.reader.table(this.model.level.entity).get(clean(item[level]));
      const part = owner ? this.partNumberOf(owner) : '';
      const typeName = this.typeName(item[type]);
      return { rec: item, key: activityKey(number, part, typeName), part, typeName, deleted: this.gone(entity, item) };
    });
  }

  planWorld(project: string, folder: string): PlanWorld {
    const number = clean(this.projectRecord(project, true)?.[this.model.project.number]) || project.trim();
    const living = new Set<string>();
    const deletedActivities = new Map<string, string>();
    for (const item of this.items(project)) {
      if (!item.deleted) living.add(item.key);
      else if (!deletedActivities.has(item.key)) deletedActivities.set(item.key, `${number}${item.part === '' ? '' : ` / ${item.part}`} - ${item.typeName} (${this.deletedPhrase(item.rec)})`);
    }
    for (const key of living) deletedActivities.delete(key);
    return {
      folderRows: this.entries(project).filter((entry) => folderKey(entry.folder) === folderKey(folder)), levels: this.levels(project), deletedActivities,
      now: this.services.clock(), defaultScope: this.spec.defaultScope,
    };
  }

  infoWorld(project: string): InfoWorld {
    const { model, reader } = this;
    const projectRec = this.projectRecord(project);
    const levels = new Map<string, Rec>();
    for (const level of this.levelRecords(project)) {
      const key = normalizeCode(this.partNumberOf(level));
      if (!this.gone(model.level.entity, level) && !this.isClosing(level) && !levels.has(key)) levels.set(key, level);
    }
    const asRecord = (rec: Rec | undefined): InfoRecord | undefined => (rec ? { id: rec.id, values: rec } : undefined);
    const fieldOf = (entity: string, field: string) => reader.entityDef(entity)?.fields.find((candidate) => candidate.key === field);
    const comments = model.project.comments;
    return {
      project: project.trim(),
      levelEntity: model.level.entity,
      level: (part) => asRecord(levels.get(part)),
      record: (entity, part) => {
        const level = levels.get(part);
        if (!level || entity !== model.level.partEntity) return undefined;
        const rec = reader.table(entity).get(clean(level[model.level.part]));
        return rec && !this.gone(entity, rec) ? asRecord(rec) : undefined;
      },
      hasField: (entity, field) => fieldOf(entity, field) !== undefined,
      fieldLabel: (entity, field) => fieldOf(entity, field)?.label ?? field,
      comments: projectRec && comments && fieldOf(model.project.entity, comments)
        ? { projectId: projectRec.id, entity: model.project.entity, field: comments, existing: typeof projectRec[comments] === 'string' ? (projectRec[comments] as string) : '' } : undefined,
      maxText: this.spec.maxText ?? 32767,
      cutMark: this.spec.cutMark ?? ' [...]',
    };
  }
}
