// The PN Level: one part in one project (table tb_transition, inventory 02 § 4.2).
import type { EntityDef, FieldDef, FieldKind } from '../../../domain/model/schema';
import { bool, code, copy, date, deletionMarks, int, list, memo, money, num, ref, sys, text } from '../fields';
import type { Extra } from '../fields';
import { levelFieldsLayout } from '../features/level-fields';
import { CUSTOM, LEGACY, PROJECT_ARCHIVE, table } from './shared';

// R-SCH-115: the ECE information of a PN Level is written by the ECE import alone; the form and the grid show it read only.
const ECE: Extra = { ...CUSTOM, readOnly: true, group: 'ece', help: 'Written by the ECE import; empty = nothing imported.' };

/**
 * R-DAT-97: the supplier facade. Fourteen read-only columns copied from the
 * first CURRENT and the first FUTURE sourcing line of the PN Level; the two
 * costs only when that line is in USD (another currency leaves them empty).
 */
function facade(
  key: string, header: string, role: 'CURRENT' | 'FUTURE', source: string, kind: FieldKind = 'text',
): FieldDef {
  const options = { facade: { entity: 'sourcing', role, field: source, ...(kind === 'money' ? { currency: 'USD' } : {}) } };
  const extra: Extra = { readOnly: true, derived: 'tracker.supplierFacade', group: 'supplier', options };
  if (kind === 'money') return money(key, header, extra);
  if (kind === 'ref') return ref(key, header, 'supplier', { ...extra, onTargetRemoved: 'clear' });
  return kind === 'code' ? code(key, header, extra) : text(key, header, extra);
}

// R-DAT-94: one living PN Level per project and part; R-DAT-36: deleted with its
// project, its deletion cascades to its activities; R-DAT-45: archived with its project.
const base: EntityDef = {
  key: 'transition',
  label: 'PN Level',
  labelPlural: 'PN Levels',
  // R-DAT-39, R-APP-56 (Dom_Deleted.NamingLevel): a deleted PN Level is named "P1 / 123", never by its identifier.
  ...table('tb_transition', 'Transitions', 'uuid', 'Transition ID', { naturalKey: 'PROJECT|PART', deletedLabel: '{projectNumber} / {partNumber}' }),
  uniques: [{ name: 'project and part', fields: ['project', 'part'], scope: 'live' }],
  parent: { entity: 'project', field: 'project' },
  titleField: 'partNumber',
  removal: 'soft',
  undo: true,
  archiveScope: PROJECT_ARCHIVE,
  class: 'work',
  fields: [
    copy('projectNumber', 'Project Number', 'project', 'number', 'code'),
    copy('projectName', 'Project Name', 'project', 'name'),
    copy('partNumber', 'Part Number', 'part', 'number', 'code'),
    code('newPartNumber', 'New Part Number'),
    facade('currentSupplierNumber', 'PN current supplier code', 'CURRENT', 'supplierNumber', 'code'),
    facade('currentSupplierName', 'PN Current supplier name', 'CURRENT', 'supplierName'),
    facade('currentSupplyMode', 'PN VSM - USM (current)', 'CURRENT', 'materialSupplyMode'),
    facade('currentUnitCost', 'Actual Cost (USD)', 'CURRENT', 'unitCost', 'money'),
    facade('currentNre', 'Actual NRE (USD)', 'CURRENT', 'nre', 'money'),
    facade('currentPlant', 'PN Plant location (current)', 'CURRENT', 'plant'),
    facade('futureSupplierNumber', 'PN future Supplier code', 'FUTURE', 'supplierNumber', 'code'),
    facade('futureSupplierName', 'PN future supplier name', 'FUTURE', 'supplierName'),
    facade('futureSupplyMode', 'PN VSM - USM (future)', 'FUTURE', 'materialSupplyMode'),
    facade('futureUnitCost', 'Future Cost (USD)', 'FUTURE', 'unitCost', 'money'),
    facade('futureNre', 'Future NRE (USD)', 'FUTURE', 'nre', 'money'),
    facade('futurePlant', 'PN Plant location (future)', 'FUTURE', 'plant'),
    // Filters the items of the Phase Template applied to the PN Level (C-CFG-18).
    list('substantiationType', 'Substantiation Type', 'SUBSTANTIATION_TYPE'),
    list('status', 'Status', 'WORK_STATUS', { emptyMeans: 'OPEN' }),
    text('projectCoordinator', 'Project Coordinator'),
    text('maName', 'MA name', CUSTOM),
    text('pceName', 'PCE name', CUSTOM),
    text('stoName', 'STO name', CUSTOM),
    memo('comments', 'PN Comments'),
    sys('id', 'Transition ID'),
    ref('project', 'Project ID', 'project', { required: true }),
    ref('part', 'Part ID', 'part', { required: true }),
    facade('currentSupplier', 'Actual Supplier ID', 'CURRENT', 'supplier', 'ref'),
    facade('futureSupplier', 'Future Supplier ID', 'FUTURE', 'supplier', 'ref'),
    text('purchaseOrganisation', 'PN Purchase organisation', CUSTOM),
    text('planningParameters', 'Planning Parameters', LEGACY),
    text('transitionDecision', 'Transition Decision', LEGACY),
    text('nreStatus', 'PN NRE status (Payed)', CUSTOM),
    num('contingencyCost', 'Contingency Cost', LEGACY),
    bool('contingencyHardwareRequired', 'Contingency Hardware Required', LEGACY),
    bool('toolingRequired', 'Tooling Required', LEGACY),
    text('substantiationRequirements', 'Substantiation Requirements', LEGACY),
    text('engineeringRequirement', 'Engineering Requirement', LEGACY),
    text('actionOwners', 'PN Actionnees', CUSTOM),
    text('riskReleaseStatus', 'Risk Release Status', LEGACY),
    date('currentSupplierCoverageEndDate', 'Current Supplier Coverage End Date', CUSTOM),
    text('priority', 'Priority'),
    ...deletionMarks(),
    num('eceQtyNewHardware', 'ECE QTY New HW', ECE),
    num('eceQtyOldHardware', 'ECE QTY Old HW', ECE),
    text('eceChangeRequest', 'ECE Change Request', ECE),
    text('eceNewPartRequired', 'ECE New PN Required', ECE),
    num('eceConsumedMaterialQty', 'ECE Consumed Material Qty', ECE),
    memo('eceComments', 'ECE Comments', ECE),
    text('nnpoNumber', 'NNPO #', CUSTOM),
    text('dvpmCramCrNumber', 'DVPM / CRAM / CR #', CUSTOM),
    text('projectSpace', 'Project Space', CUSTOM),
    text('engineModel', 'PN Engine Model', CUSTOM),
    text('ppapFlag', 'PPAP PN Flag', CUSTOM),
    int('developmentPartQty', 'Development part QTY', { ...CUSTOM, min: 0 }),
    int('contingencyPartQty', 'Contingency part QTY', { ...CUSTOM, min: 0 }),
    text('eceNumber', 'ECE #', CUSTOM),
    text('pnStatus', 'PN Status (DVP/CR/CRAM)', CUSTOM),
    text('nha', 'PN NHA', CUSTOM),
    text('rmInformation', 'RM information', CUSTOM),
    date('nnpoDate', 'PN NNPO Date', CUSTOM),
    text('shoppingCartNumber', 'PN Shopping cart #', CUSTOM),
    text('toolingGoNogo', 'PN Tooling - Go- Nogo', CUSTOM),
    text('ppapStatus', 'PPAP PN Status (Interim D to Full)', CUSTOM),
    int('ppapQuantityAtPwc', 'PPAP PN Quantity of pces @ PWC', { ...CUSTOM, min: 0 }),
    text('rfaNumber', 'PN RFA #', CUSTOM),
    text('rfaStatus', 'PN RFA Status', CUSTOM),
    text('qnNumber', 'PN QN #', CUSTOM),
    text('qnStatus', 'PN QN # Status', CUSTOM),
  ],
};

// F-SCH-39: the groups of the "PN Level Fields" view are the layout of the form (changed in Configuration > Forms).
export const transition: EntityDef = { ...base, options: { ...base.options, formLayout: levelFieldsLayout(base.fields) } };
