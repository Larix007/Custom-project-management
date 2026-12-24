// The delivered catalogue as seed rows: activity types, stages, roles, document
// types, currencies, the DEFAULT Milestone Template (inventory 09; the VBA
// source decides: Set_Catalog, Dom_Rules, Doc_Rules, Dom_Currency).
import { ACTIVITY_TYPE_TUPLES, ROLE_TUPLES } from './catalogue.data';
import { REFERENCE_TYPE_TUPLES } from './documents.data';

type Row = Record<string, unknown>;

/** A list of codes as the Tracker writes it ("A;B", a comma is read too) -> the codes. */
export function splitCodes(text: string): string[] {
  const seen = new Set<string>();
  for (const part of text.replace(/,/g, ';').split(';')) {
    const code = part.trim().toUpperCase();
    if (code) seen.add(code);
  }
  return [...seen];
}

/**
 * The default chain of predecessors a new tracker receives, once (R-CFG-32,
 * Set_Catalog.ChainPredecessors, Set_Rules.ChainedPredecessors without parallel
 * flag): in Sort Order (ties in the order of the table), each type follows the
 * type above it; the first one starts the chain.
 */
export function chainedPredecessors(types: readonly { code: string; sortOrder: number }[]): Map<string, string[]> {
  const ordered = types.map((type, index) => ({ ...type, index }))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.index - b.index);
  const chain = new Map<string, string[]>();
  let previous: string | undefined;
  for (const type of ordered) {
    chain.set(type.code, previous === undefined ? [] : [previous]);
    previous = type.code;
  }
  return chain;
}

const TYPE_CHAIN = chainedPredecessors(ACTIVITY_TYPE_TUPLES.map(([code, , sortOrder]) => ({ code, sortOrder })));

/**
 * C-CFG-11: the 76 delivered Activity Types (Set_Catalog.TypeDefinitions, SeedActivityTypes):
 * Default Status OPEN; no Task Template (no checklist is delivered), Parallel With
 * Previous, Default Expense Category and Default Budget Type left empty.
 */
export const activityTypeSeeds: Row[] = ACTIVITY_TYPE_TUPLES.map(
  ([code, name, sortOrder, defaultLeadTime, level, referenceType, isActive, stage]) => ({
    id: code,
    name,
    isActive,
    sortOrder,
    defaultStatus: 'OPEN',
    defaultLeadTime,
    level,
    ...(referenceType ? { referenceType } : {}),
    predecessors: TYPE_CHAIN.get(code) ?? [],
    ...(stage ? { stage } : {}),
  }),
);

/** The codes of the delivered types in catalogue order (Sort Order). */
export const activityTypeCodesInOrder: string[] = [...ACTIVITY_TYPE_TUPLES]
  .map(([code, , sortOrder], index) => ({ code, sortOrder, index }))
  .sort((a, b) => a.sortOrder - b.sortOrder || a.index - b.index)
  .map((type) => type.code);

// C-CFG-13 (Dom_Rules.DefaultStageRow): the five stages of eSync with their colours. S03
// (Execution) is retired: its id is never given again (a new stage starts at S07).
export const stageSeeds: Row[] = [
  { id: 'S01', name: 'Sourcing Strategy', color: '#1f2a44', onTransitions: false, sortOrder: 1 },
  { id: 'S02', name: 'Project Launch', color: '#22a7d6', onTransitions: false, sortOrder: 2 },
  { id: 'S04', name: 'Development', color: '#f2c500', onTransitions: true, sortOrder: 3 },
  { id: 'S05', name: 'Substantiation', color: '#9b3f73', onTransitions: true, sortOrder: 4 },
  { id: 'S06', name: 'Project Take over', color: '#3dbf9a', onTransitions: true, sortOrder: 5 },
];

// C-CFG-12 (Set_Catalog.RoleDefinitions, SeedRoles): the 23 roles, active.
export const roleSeeds: Row[] = ROLE_TUPLES.map(([code, name, scope, sortOrder]) => ({
  code, name, scope, isActive: true, sortOrder,
}));

// Doc_Rules.DefaultTypeDefinitions, Doc_Types.SeedDefaults: the delivered document types, active.
export const referenceTypeSeeds: Row[] = REFERENCE_TYPE_TUPLES.map(([code, name, formNumber, scope, phase, sortOrder]) => ({
  id: code,
  name,
  ...(formNumber ? { formNumber } : {}),
  scope,
  phase,
  sortOrder,
  isActive: true,
}));

// Dom_Currency.DeliveredCodes: USD, the delivered default (rate 1), and CAD
// without rate (the application does not invent one).
export const currencySeeds: Row[] = [{ id: 'USD', rate: '1' }, { id: 'CAD' }];

export const DEFAULT_MILESTONE_TEMPLATE = 'DEFAULT';

export const milestoneTemplateSeeds: Row[] = [{ id: DEFAULT_MILESTONE_TEMPLATE, name: 'Default (from catalogue)' }];

/** name, level, Closing Activity (type code, "" = none), required type codes joined by ";" (Dom_Rules.DefaultGateRow). */
const DEFAULT_MILESTONES: readonly (readonly [string, 'PROJECT' | 'TRANSITION', string, string])[] = [
  ['Initiating', 'PROJECT', 'INIT_TRANSITION_REQUEST', 'INIT_TRANSITION_REQUEST;INIT_SOURCE_SELECTION'],
  ['Pre-Gate A', 'PROJECT', 'LAUNCH_PRE_GATE_A', 'LAUNCH_PRE_GATE_A'],
  ['Gate A', 'PROJECT', 'LAUNCH_GATE_A', 'LAUNCH_GATE_A;LAUNCH_ECE;LAUNCH_BC;LAUNCH_MAM;LAUNCH_ECAR'],
  ['Gate B', 'PROJECT', 'LAUNCH_GATE_B', 'LAUNCH_GATE_B'],
  ['Gate C', 'TRANSITION', 'TAKEOVER_GCA', 'TAKEOVER_GCA;DEV_RM_ALLOC;DEV_SHD;DEV_PPAP;DEV_HPOD;DEV_DVP;TAKEOVER_PPAPIA'],
  ['Post-Gate C - Transition Completed', 'TRANSITION', 'TAKEOVER_SAPPC', 'TAKEOVER_SAPPC'],
  // "Not officially defined": a project Milestone without Closing Activity nor required type.
  ['Post-Gate C - Project Closing', 'PROJECT', '', ''],
];

// C-CFG-16: the seven Milestones of the DEFAULT template, DEFAULT-01 to DEFAULT-07.
export const milestoneSeeds: Row[] = DEFAULT_MILESTONES.map(([name, level, closingType, required], index) => ({
  id: `${DEFAULT_MILESTONE_TEMPLATE}-${String(index + 1).padStart(2, '0')}`,
  template: DEFAULT_MILESTONE_TEMPLATE,
  name,
  level,
  ...(closingType ? { closingType } : {}),
  requiredTypes: splitCodes(required),
  sortOrder: index + 1,
}));
