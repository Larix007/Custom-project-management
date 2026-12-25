// The optional parts of the work options: the people of a project (roles and
// assignments), the suppliers of a line (sourcing), the templates that create
// items, the milestones and the dated events. A pack names the entities and
// the fields; a part left out switches its rules off.

/** Roles held by people on the lines of a project. */
export interface PeopleOptions {
  roles?: {
    entity: string;
    /** `scope` holds the key of the only level the role is held at, or `anyScope`. */
    fields: { code?: string; scope?: string };
    /** The scope value that accepts every level (also what an empty scope reads). */
    anyScope: string;
    /** R-SCH-47: what the refusal of a scope adds when a place named is deleted; `{line}` is the level lost. Default: "must first be restored". */
    restoreHint?: string;
  };
  assignments?: {
    entity: string;
    fields: { role: string; person: string; primary?: string };
    /** The field of an assignment that names its line, by level key. */
    lineFields: Record<string, string>;
  };
  persons?: { entity: string; fields: { firstName?: string; lastName?: string; email?: string } };
}

/** The supplier lines of a line of the project, by sourcing role (current, future…). */
export interface SourcingOptions {
  entity: string;
  fields: { line: string; role: string; supplier: string; share?: string; currency?: string; quote?: string };
  /** The level whose lines carry sourcing lines. */
  level: string;
  roleList: string;
  /** Fields that hold whole days, zero or more. */
  wholeDays: string[];
  /** Fields that hold an amount in the currency of the line. */
  amounts: string[];
  /** Text fields compared to tell whether the lines changed (R-SCH-45). */
  texts: string[];
  suppliers?: { entity: string; fields: { number: string; name?: string; status?: string }; inactive?: string };
  quotes?: {
    entity: string;
    /** `line`: the line of the project the quote was given for: a sourcing line designates a quote of ITS line only. */
    fields: { supplier?: string; line?: string; number?: string; receivedOn?: string; expiresOn?: string; currency?: string };
    /** The amounts of a line compared with those of its quote. */
    compare: { line: string; quote: string }[];
  };
  /** The currency an empty currency reads, and the only one the "facade" amounts are copied in. */
  baseCurrency: string;
}

/** Templates that give a project its items (phase templates): a list of types with their own settings. */
export interface TemplateOptions {
  entity: string;
  nameField: string;
  items: {
    entity: string;
    fields: { template: string; type: string; titles?: string; leadTime?: string; predecessors?: string; sort?: string; subset?: string };
  };
  /** The field of the root record that names the template its project follows. */
  projectField: string;
  /** The field of a line whose value chooses the items reserved to a subset (a multi-list on the item). */
  subsetField?: string;
  subsetList?: string;
}

/** Milestones: named gates that require items of given types. */
export interface MilestoneOptions {
  entity: string;
  fields: { template?: string; name: string; level?: string; closingType?: string; requiredTypes?: string; sort?: string };
  templates?: { entity: string; nameField: string; projectField: string };
}

/** Stages (phases) that group the types of the catalogue. */
export interface StageOptions {
  entity: string;
  fields: { name: string; color?: string; sort?: string; lowerLevels?: string };
  /** Prefix and lowest number of the identifiers given to new stages ("S", 6 gives S07). */
  idPrefix?: string;
  idFloor?: number;
}

/** Dated events of a project (a journal the budget may read). */
export interface EventOptions {
  entity: string;
  fields: { project: string; date: string; month?: string; line?: string; category?: string; description: string };
  maxDescription: number;
}
