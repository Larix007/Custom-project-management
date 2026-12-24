// What a pack says of its documents (`features.documents`): which records
// hold a file or a link (the "holders"), what they are attached to, how their
// folder is named, the catalogue of their types, the rules of the quotes.
// Nothing here names an entity of a pack: every name comes from the options,
// and may be changed in the application (workspace overrides of the feature).
import { BLOCKED_EXTENSIONS } from './paths';

export const DOCUMENTS_FEATURE = 'documents';

/** A level a type of document is meant for: the code stored in the type, the word shown, the link it asks for. */
export interface ScopeDef {
  code: string;
  label?: string;
}

/** One record a holder may be attached to. */
export interface HolderParent {
  /** The reference field of the holder. */
  field: string;
  entity: string;
  /** The scope of the types this parent accepts (R-IMP-55). */
  scope?: string;
  /** From the parent record to the number that names its folder: ["number"], or ["project", "number"] through a link (R-IMP-61). */
  container: string[];
}

/** The rules of a document that has a type, a number and a status (R-IMP-55..57). */
export interface ReferenceRules {
  typeField: string;
  numberField: string;
  statusField?: string;
  approvedOnField?: string;
  /** The status that asks for the approval date. */
  approvedStatus?: string;
  /** Fields that never change once the document exists (R-IMP-56). */
  frozen: string[];
}

/** The lines that designate a quote, compared with it (R-IMP-67, R-IMP-68). */
export interface DesignationDef {
  entity: string;
  quoteField: string;
  parentField: string;
  roleField?: string;
  supplierField?: string;
  unitField: string;
  nreField: string;
  currencyField?: string;
  /** Two amounts closer than this are the same (in units of the currency). */
  tolerance: number;
}

/** The rules of a quote (R-IMP-64..68). */
export interface QuoteRules {
  /** A quote holds at least one of these (R-IMP-64). */
  anyOf: string[];
  numberField: string;
  supplierField?: string;
  supplierNumberField?: string;
  receivedOnField: string;
  expiresOnField: string;
  unitField: string;
  nreField: string;
  currencyField?: string;
  /** The currency an empty one stands for. */
  defaultCurrency?: string;
  /** The suppliers offered: those whose status field holds the active value (R-IMP-66). */
  suppliers?: { entity: string; numberField: string; nameField: string; statusField?: string; activeStatus?: string };
  designation?: DesignationDef;
}

export interface HolderDef {
  entity: string;
  /** The word of the messages: the key `documents.noun.<noun>`. */
  noun: string;
  /** The text field that keeps the filed path or the address of the link. */
  pathField: string;
  parents: HolderParent[];
  /** R-IMP-55: exactly one parent is filled. */
  exactlyOneParent?: boolean;
  /** The folder under the container: the value of a field of the holder (its type code), or a fixed code. */
  folder: { field: string } | { code: string };
  reference?: ReferenceRules;
  quote?: QuoteRules;
}

/** The catalogue of the types of documents (R-IMP-58, R-IMP-59). */
export interface TypeCatalogue {
  entity: string;
  nameField: string;
  formField?: string;
  scopeField?: string;
  phaseField?: string;
  sortField?: string;
  /** C-IMP-34: a type added takes the highest order plus this step (10 when absent). */
  sortStep?: number;
  activeField?: string;
  /** R-IMP-58: a type is never deleted, only deactivated (false or absent: a type no document uses can go). */
  permanent?: boolean;
  scopes: ScopeDef[];
  /** What "Restore Default" brings back when the code is absent. */
  defaults: { code: string; name: string; form?: string; scope?: string; phase?: string; sort?: number }[];
}

export interface DocumentOptions {
  holders: HolderDef[];
  types?: TypeCatalogue;
  /** The settings that keep the limits (C-IMP-36): largest file in megabytes, extensions refused. */
  maxSizeSetting?: string;
  blockedSetting?: string;
  maxFileMb: number;
  blockedExtensions: string[];
}

/** The options as a pack writes them: the limits are optional (the engine gives its own). */
export type DocumentFeature = Omit<DocumentOptions, 'maxFileMb' | 'blockedExtensions'> & {
  maxFileMb?: number;
  /** A list, or one text ("exe, bat, …") the workspace can change as an option of the feature. */
  blockedExtensions?: string[] | string;
};

export const DEFAULT_MAX_FILE_MB = 25;

/** The options as the pack gives them, completed; undefined when the pack has no document. */
export function readDocumentOptions(raw: unknown): DocumentOptions | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const given = raw as Partial<DocumentFeature>;
  if (!Array.isArray(given.holders) || given.holders.length === 0) return undefined;
  return {
    ...given,
    holders: given.holders,
    maxFileMb: typeof given.maxFileMb === 'number' && given.maxFileMb > 0 ? given.maxFileMb : DEFAULT_MAX_FILE_MB,
    blockedExtensions: Array.isArray(given.blockedExtensions) ? given.blockedExtensions : parseExtensions(given.blockedExtensions) ?? [...BLOCKED_EXTENSIONS],
  };
}

export const holderOf = (options: DocumentOptions | undefined, entity: string): HolderDef | undefined =>
  options?.holders.find((holder) => holder.entity === entity);

/** The extensions refused, as a setting writes them: "exe, bat; cmd". */
export function parseExtensions(text: unknown): string[] | undefined {
  if (typeof text !== 'string' || text.trim().length === 0) return undefined;
  return text.split(/[\s,;]+/).map((item) => item.trim().toLowerCase().replace(/^\./, '')).filter((item) => item.length > 0);
}
