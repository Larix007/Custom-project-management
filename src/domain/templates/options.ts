// What a pack says of its project templates (`features.projectTemplates`):
// where a model is kept, and which records of a project it carries.
export const PROJECT_TEMPLATES_FEATURE = 'projectTemplates';

/** One kind of record a model carries. Parts are listed parents first. */
export interface TemplatePart {
  entity: string;
  /** The field that links the record to its project… */
  project?: string;
  /** …or to its parent, itself a record of the model (the criteria of a gate). */
  parent?: { field: string; entity: string };
  /** Date fields, kept as a number of days from the start of the project. */
  dates: string[];
  /** Fields that name other records of the model (a phase, a parent task, predecessors). */
  refs: string[];
  /** Fields a new project starts afresh with (status, progress, decisions). */
  reset: string[];
}

export interface ProjectTemplateOptions {
  entity: string;
  fields: { name: string; description?: string; content: string };
  project: {
    entity: string;
    start?: string;
    end?: string;
    /** Fields of the project the model keeps. */
    copy: string[];
    /** Fields asked when a project is created from a model. */
    naming: string[];
  };
  parts: TemplatePart[];
  /** The steps kept on their own (the phases of the house, each with its usual duration): picked and added to a project. */
  steps?: StepCatalogueOptions;
}

export interface StepCatalogueOptions {
  entity: string;
  fields: { name: string; duration?: string; notes?: string };
  /** The step of a project made from one. */
  target: { entity: string; fields: { project: string; name: string; start?: string; end?: string; notes?: string; sort?: string } };
}

export function readProjectTemplateOptions(raw: unknown): ProjectTemplateOptions | undefined {
  const given = raw as Partial<ProjectTemplateOptions> | undefined;
  return given?.entity && given.fields?.content && given.project?.entity && Array.isArray(given.parts) ? (given as ProjectTemplateOptions) : undefined;
}
