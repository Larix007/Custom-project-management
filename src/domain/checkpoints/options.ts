// What a pack says of its checkpoints (`features.checkpoints`): one concept,
// two kinds. "derived": the state is computed from required types and a
// closing item (never stored). "approval": a gate with criteria, approvers
// and a decision. Every name, threshold and filter comes from here, and may be
// changed in the application (workspace overrides of the feature).
import type { DerivedState } from './derived';

export const CHECKPOINTS_FEATURE = 'checkpoints';

/** One choice of the "Show" filter: every row, the rows of some states, or the rows that list something. */
export interface ShowDef {
  code: string;
  states?: DerivedState[];
  has?: 'missing' | 'unjustified' | 'overrun';
}

export interface DerivedOptions {
  /** C-PLN-47: a checkpoint due within this many days is "due soon". */
  soonDays: number;
  /** R-PLN-60, C-PLN-51: the choices of the Show filter; the first one shows everything. */
  shows: ShowDef[];
  /** The list that names the choices, and the user settings that keep the filters (C-PLN-51, C-PLN-52). */
  showList?: string;
  showSetting?: string;
  projectSetting?: string;
  /** C-PLN-53: the columns of the view, in order. */
  columns: string[];
  /**
   * F-PLN-39 (Gat_View.LabelsOf): how the view names a line of each level, by the key of the level: the fields written one after
   * the other ("number - name"), a dot following a reference (`part.description`). Without it, the label of the line.
   */
  labels?: Record<string, string[]>;
  /** The prefix of the identifier of a new template (C-CFG-17). */
  templatePrefix: string;
  /** R-CFG-28: the template given to the records created without one; it cannot be deleted. */
  defaultTemplate?: string;
  /** R-CFG-28, C-CFG-16: the checkpoints "Restore Defaults" brings back (level, closing type and required types by code). */
  defaults: { name: string; level: string; closing: string; required: string[] }[];
}

/** A decision on an approval gate: the role of the status it gives the gate, and what it asks for. */
export interface DecisionDef {
  key: string;
  /** The status of the gate that carries this role is written. */
  role: string;
  /** A comment (the conditions, the reason) must be written. */
  needsComment?: boolean;
  /** Refused while a criterion is not met or an approver has not approved. */
  needsAll?: boolean;
  /** Offers a new target date (a deferral). */
  asksDate?: boolean;
}

export interface ApprovalOptions {
  gate: { entity: string; fields: { project: string; name: string; status: string; phase?: string; date?: string; decidedOn?: string; decision?: string; conditions?: string } };
  statusList: string;
  criteria?: { entity: string; fields: { gate: string; label: string; met: string; note?: string } };
  approvers?: { entity: string; list: string; fields: { gate: string; person: string; role?: string; decision: string; decidedOn?: string; comment?: string } };
  /** The decisions taken, appended one by one and never changed. */
  history?: { entity: string; fields: { gate: string; decision: string; on: string; by: string; comment: string } };
  decisions: DecisionDef[];
  /** The steps the gates stand between (the phases of a project). */
  phases?: { entity: string; statusList: string; fields: { project: string; status: string; sort?: string } };
  /** A step cannot start while the gate of an earlier step is not passed. */
  blocking: boolean;
}

export interface CheckpointOptions {
  derived?: DerivedOptions;
  approval?: ApprovalOptions;
}

export const DEFAULT_SHOWS: ShowDef[] = [
  { code: 'ALL' }, { code: 'LATE', states: ['late'] }, { code: 'SOON', states: ['soon'] },
  { code: 'MISSING', has: 'missing' }, { code: 'UNJUSTIFIED', has: 'unjustified' }, { code: 'DONE', states: ['done'] },
];
export const DERIVED_COLUMNS = ['project', 'name', 'line', 'date', 'state', 'closed', 'missing', 'missingTypes', 'unjustified', 'daysLate'] as const;

/** The options as the engine reads them: what the pack leaves out takes the default of the engine. */
export function readCheckpointOptions(raw: unknown): CheckpointOptions {
  const given = (raw ?? {}) as { derived?: Partial<DerivedOptions>; approval?: Partial<ApprovalOptions> };
  const out: CheckpointOptions = {};
  if (given.derived) {
    const soon = Number(given.derived.soonDays);
    out.derived = {
      ...given.derived,
      soonDays: Number.isFinite(soon) && soon >= 0 ? Math.floor(soon) : 28,
      shows: given.derived.shows?.length ? given.derived.shows : DEFAULT_SHOWS,
      columns: given.derived.columns?.length ? given.derived.columns : [...DERIVED_COLUMNS],
      templatePrefix: given.derived.templatePrefix ?? 'TPL-',
      defaults: given.derived.defaults ?? [],
    };
  }
  if (given.approval?.gate && given.approval.statusList) {
    out.approval = { ...given.approval, gate: given.approval.gate, statusList: given.approval.statusList, decisions: given.approval.decisions ?? [], blocking: given.approval.blocking === true };
  }
  return out;
}
