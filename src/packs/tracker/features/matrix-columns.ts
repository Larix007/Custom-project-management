// The catalogue of the fixed columns of the Schedule (C-SMX-01), in the order
// of the original code: code, header, family, where the value lives, flags.
// Source: "entity.field" (the record that owns the value: it is edited there,
// R-SMX-51), "@ROLE.field" (the first sourcing line of the role),
// "@ROLE>supplier.field" (the supplier of that line), "=name" (computed).
// Flag E: typed in place; flag P: the entry picks another record for the role; flag R: a blank is refused
// (R-SMX-52: the closed lists of the forms). Data only.
import type { DerivedSpec, FixedColumn } from '../../../domain/matrix/options';

type Row = [code: string, header: string, family: string, source: string, flags?: string];

const DERIVED: Record<string, DerivedSpec> = {
  // R-SMX-28: the open activity of lowest rank, "<stage> - <type>".
  step: { name: 'currentStep' },
  // R-SMX-29: "<STATUS> (<step>)".
  statusStep: { name: 'statusWithStep', entity: 'project', field: 'status' },
  // R-SMX-30: the CURRENT sourcing lines beyond the first.
  otherCurrent: { name: 'roleExtraCount', role: 'CURRENT' },
  // R-SMX-31: looked up on the first FUTURE sourcing line.
  unitPrice: { name: 'roleField', role: 'FUTURE', field: 'unitCost' },
  tooling: { name: 'roleField', role: 'FUTURE', field: 'toolingCost' },
  rawMaterial: { name: 'roleField', role: 'FUTURE', field: 'rawMaterial' },
  // R-SMX-31, C-SMX-80: the demand of the part for the current calendar year.
  demand: { name: 'yearValue', entity: 'partDemand', matchField: 'part', owner: 'part', yearField: 'year', field: 'quantity' },
  // R-SMX-32, C-SMX-40: the ECE comments on one line, 255 characters at most.
  eceLine: { name: 'flatText', entity: 'transition', field: 'eceComments', max: 255 },
  eceProject: { name: 'flatText', entity: 'project', field: 'eceComments', max: 255 },
};

/** R-SMX-54: the columns whose text names another record: Related Project holds the NUMBER of a project of the tracker. */
const NAMES: Record<string, { entity: string; field: string }> = { 'P.REL': { entity: 'project', field: 'number' } };

const ROWS: Row[] = [
  ['PN', 'Project number (RSG/PID)', 'PROJECT', 'project.number'],
  ['PNAME', 'Project name', 'PROJECT', 'project.name', 'E'],
  ['P.MAM', 'MAM #', 'PROJECT', 'project.mamNumber', 'E'],
  ['P.BCM', 'Business Case #', 'PROJECT', 'project.businessCaseNumber', 'E'],
  ['P.ECAR', 'eCAR #', 'PROJECT', 'project.ecarNumber', 'E'],
  ['PIO', 'Project IO # (Budget and Capital)', 'PROJECT', 'project.ioNumber', 'E'],
  ['P.SCOPE', 'Project Scope', 'PROJECT', 'project.scope', 'E'],
  ['P.LEADER', 'Project Leader name', 'PROJECT', 'project.leaderName', 'E'],
  ['P.START', 'Project Start date (Handoff de WATS)', 'PROJECT', 'project.startDate', 'E'],
  ['T.NNPO', 'NNPO #', 'TRANSITION', 'transition.nnpoNumber', 'E'],
  ['T.DVPM', 'DVPM / CRAM / CR #', 'TRANSITION', 'transition.dvpmCramCrNumber', 'E'],
  ['T.SPACE', 'Project Space', 'TRANSITION', 'transition.projectSpace', 'E'],
  ['PART', 'Part number', 'PART', 'part.number'],
  ['PDESC', 'PN Description', 'PART', 'part.description', 'E'],
  ['T.ENGINE', 'PN Engine Model', 'TRANSITION', 'transition.engineModel', 'E'],
  ['T.PPAP', 'PPAP PN Flag', 'TRANSITION', 'transition.ppapFlag', 'E'],
  ['T.UPRICE', 'Unit Price (future source)', 'DERIVED', '=unitPrice'],
  ['T.NRE', 'PN NRE status (Payed)', 'TRANSITION', 'transition.nreStatus', 'E'],
  ['T.DEVQTY', 'Development part QTY', 'TRANSITION', 'transition.developmentPartQty', 'E'],
  ['T.CONTQTY', 'Contingency part QTY', 'TRANSITION', 'transition.contingencyPartQty', 'E'],
  ['T.TOOLING', 'Tooling cost', 'DERIVED', '=tooling'],
  ['T.ECENO', 'ECE #', 'TRANSITION', 'transition.eceNumber', 'E'],
  ['T.PNSTAT', 'PN Status (DVP/CR/CRAM)', 'TRANSITION', 'transition.pnStatus', 'E'],
  ['T.PCE', 'PCE name', 'TRANSITION', 'transition.pceName', 'E'],
  ['T.STOPE', 'STO name', 'TRANSITION', 'transition.stoName', 'E'],
  ['T.MAME', 'MA name', 'TRANSITION', 'transition.maName', 'E'],
  ['T.NHA', 'PN NHA', 'TRANSITION', 'transition.nha', 'E'],
  ['T.RM', 'PN RM (To be review)', 'DERIVED', '=rawMaterial'],
  ['T.RMINFO', 'RM information', 'TRANSITION', 'transition.rmInformation', 'E'],
  ['AUSM', 'PN VSM - USM (current)', 'TRANSITION', '@CURRENT.materialSupplyMode', 'E'],
  ['FUSM', 'PN VSM - USM (future)', 'TRANSITION', '@FUTURE.materialSupplyMode', 'E'],
  ['T.APLANT', 'PN Plant location (current)', 'TRANSITION', '@CURRENT.plant'],
  ['T.FPLANT', 'PN Plant location (future)', 'TRANSITION', '@FUTURE.plant'],
  ['T.PURCH', 'PN Purchase organisation', 'TRANSITION', 'transition.purchaseOrganisation', 'E'],
  ['ASNAME', 'PN Current supplier name', 'ACTUAL_SUPPLIER', '@CURRENT>supplier.name', 'EP'],
  ['ASNO', 'PN current supplier code', 'TRANSITION', '@CURRENT>supplier.number', 'EP'],
  ['FSNAME', 'PN future supplier name', 'FUTURE_SUPPLIER', '@FUTURE>supplier.name', 'EP'],
  ['FSNO', 'PN future Supplier code', 'TRANSITION', '@FUTURE>supplier.number', 'EP'],
  ['FSCTRY', 'PN Supplier Country', 'FUTURE_SUPPLIER', '@FUTURE>supplier.country'],
  ['T.COM', 'PN Comments', 'TRANSITION', 'transition.comments', 'E'],
  ['T.ACTION', 'PN Actionnees', 'TRANSITION', 'transition.actionOwners', 'E'],
  ['T.DEMAND', 'PN yearly demand', 'DERIVED', '=demand'],
  ['T.NNPODT', 'PN NNPO Date', 'TRANSITION', 'transition.nnpoDate', 'E'],
  ['T.CART', 'PN Shopping cart #', 'TRANSITION', 'transition.shoppingCartNumber', 'E'],
  ['T.TOOLGO', 'PN Tooling - Go- Nogo', 'TRANSITION', 'transition.toolingGoNogo', 'E'],
  ['T.PPAPST', 'PPAP PN Status (Interim D to Full)', 'TRANSITION', 'transition.ppapStatus', 'E'],
  ['T.PPAPQTY', 'PPAP PN Quantity of pces @ PWC', 'TRANSITION', 'transition.ppapQuantityAtPwc', 'E'],
  ['T.RFA', 'PN RFA #', 'TRANSITION', 'transition.rfaNumber', 'E'],
  ['T.RFAST', 'PN RFA Status', 'TRANSITION', 'transition.rfaStatus', 'E'],
  ['T.QN', 'PN QN #', 'TRANSITION', 'transition.qnNumber', 'E'],
  ['T.QNST', 'PN QN # Status', 'TRANSITION', 'transition.qnStatus', 'E'],
  ['T.COVEND', 'Current supplier coverage end date', 'TRANSITION', 'transition.currentSupplierCoverageEndDate', 'E'],
  ['STEP', 'Current Step', 'DERIVED', '=step'],
  ['PSTEP', 'Project Status (Current Step)', 'PROJECT', '=statusStep'],
  ['ASCOM', 'Actual Supplier Comments', 'ACTUAL_SUPPLIER', '@CURRENT>supplier.comments', 'E'],
  ['OCS', 'Other Current Suppliers', 'DERIVED', '=otherCurrent'],
  ['FSCOM', 'Future Supplier Comments', 'FUTURE_SUPPLIER', '@FUTURE>supplier.comments', 'E'],
  ['SUBST', 'PN Level Substantiation Type', 'TRANSITION', 'transition.substantiationType', 'E'],
  ['P.REL', 'Project Related Project', 'PROJECT', 'project.relatedProject', 'E'],
  ['P.COM', 'Project Comments', 'PROJECT', 'project.comments', 'E'],
  ['P.DESC', 'Project Description', 'PROJECT', 'project.description', 'E'],
  ['P.TYPE', 'Project Type', 'PROJECT', 'project.type', 'ER'],
  ['P.STAT', 'Project Status', 'PROJECT', 'project.status', 'ER'],
  ['P.PHASE', 'Project Phase', 'PROJECT', 'project.phase', 'ER'],
  ['P.CAT', 'Project Category', 'PROJECT', 'project.category', 'E'],
  ['P.BU', 'Project Business Unit', 'PROJECT', 'project.businessUnit', 'E'],
  ['P.ENG', 'Project Engine Family', 'PROJECT', 'project.engineFamily', 'E'],
  ['P.GRP', 'Project Grouping', 'PROJECT', 'project.grouping', 'E'],
  ['P.SPACE', 'Project Space (project)', 'PROJECT', 'project.projectSpace', 'E'],
  ['P.DEPT', 'Project Department Name', 'PROJECT', 'project.departmentName', 'E'],
  ['P.DEPTNO', 'Project Department Number', 'PROJECT', 'project.departmentNumber', 'E'],
  ['P.GWT', 'Project GWT Gate Status', 'PROJECT', 'project.gwtGateStatus', 'ER'],
  ['P.ECE', 'Project ECE Number', 'PROJECT', 'project.eceNumber', 'E'],
  ['P.WBS', 'Project WBS Number', 'PROJECT', 'project.wbsNumber', 'E'],
  ['P.S200', 'Project SAP 200 000000', 'PROJECT', 'project.sap200', 'E'],
  ['P.S800', 'Project SAP 800 000000', 'PROJECT', 'project.sap800', 'E'],
  ['P.NET', 'Project Network Number', 'PROJECT', 'project.networkNumber', 'E'],
  ['P.EMO', 'Project EMO Number', 'PROJECT', 'project.emoNumber', 'E'],
  ['P.END', 'Project End Date', 'PROJECT', 'project.endDate', 'E'],
  ['P.CUR', 'Project Budget Currency', 'PROJECT', 'project.budgetCurrency', 'ER'],
  ['P.PTPL', 'Phase Template', 'PROJECT', 'project.phaseTemplate', 'E'],
  ['PT.STAT', 'Part Status', 'PART', 'part.status', 'ER'],
  ['PT.COM', 'Part Comments', 'PART', 'part.comments', 'E'],
  ['T.NEWPN', 'PN Level New Part Number', 'TRANSITION', 'transition.newPartNumber', 'E'],
  ['T.STAT', 'PN Level Status', 'TRANSITION', 'transition.status', 'ER'],
  ['T.PC', 'PN Level Project Coordinator', 'TRANSITION', 'transition.projectCoordinator', 'E'],
  ['T.PRIO', 'PN Level Priority', 'TRANSITION', 'transition.priority', 'E'],
  ['T.EQNEW', 'PN Level ECE QTY New HW', 'TRANSITION', 'transition.eceQtyNewHardware'],
  ['T.EQOLD', 'PN Level ECE QTY Old HW', 'TRANSITION', 'transition.eceQtyOldHardware'],
  ['T.ECR', 'PN Level ECE Change Request', 'TRANSITION', 'transition.eceChangeRequest'],
  ['T.ENEWPN', 'PN Level ECE New PN Required', 'TRANSITION', 'transition.eceNewPartRequired'],
  ['T.ECONS', 'PN Level ECE Consumed Material Qty', 'TRANSITION', 'transition.eceConsumedMaterialQty'],
  ['T.ECECOM', 'PN Level ECE Comments', 'TRANSITION', '=eceLine'],
  ['P.ECECOM', 'Project ECE Comments', 'PROJECT', '=eceProject'],
];

/** Where a column that is not typed in the matrix is edited: the key of a message of the pack (R-SMX-51). */
function editedIn(source: string, family: string): string {
  if (source.startsWith('=ece') || /\.ece[A-Z]/.test(source)) return 'ece';
  if (source.startsWith('=')) return source === '=step' || source === '=statusStep' || source === '=otherCurrent' ? 'computed' : 'lookup';
  if (source.startsWith('@')) return 'suppliers';
  return family === 'PROJECT' ? 'project' : family === 'PART' ? 'part' : 'line';
}

function column([code, header, family, source, flags = '']: Row): FixedColumn {
  const base: FixedColumn = {
    code, header, family, editable: flags.includes('E'), editedIn: editedIn(source, family),
    ...(flags.includes('R') ? { required: true } : {}), ...(NAMES[code] ? { names: NAMES[code] } : {}),
  };
  if (source.startsWith('=')) return { ...base, derived: DERIVED[source.slice(1)] };
  if (source.startsWith('@')) {
    // "@ROLE.field": a field of the sourcing line; "@ROLE>ref.field": a field of the record that line points to.
    const through = source.includes('>');
    const [role, rest] = source.slice(1).split(through ? '>' : '.') as [string, string];
    if (!through) return { ...base, role: { role, field: rest } };
    const [ref, field] = rest.split('.') as [string, string];
    // Flag P: typing a number or a name PICKS another record for the role; it never renames one (R-SMX-54).
    return { ...base, role: { role, field: ref, ...(flags.includes('P') ? { pick: true } : {}) }, entity: ref, field };
  }
  const [entity, field] = source.split('.') as [string, string];
  return { ...base, entity, field };
}

export const fixedColumns: FixedColumn[] = ROWS.map(column);
