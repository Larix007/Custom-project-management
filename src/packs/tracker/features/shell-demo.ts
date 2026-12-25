// The demonstration of the Tracker (Set_Demo.CreateDemo, F-APP-04): 3
// suppliers, 4 parts (one with a leading zero), 3 employees, 2 projects, 4 PN
// Levels with their CURRENT and FUTURE sourcing lines, a coordinator per
// project, then the activities — project steps on the project, part steps on
// the PN Level — with forecast dates counted from the day it is loaded, and a
// forecasted cost of 13 500 on two of them. Names and numbers are fictitious.
import type { DemoDef, DemoRecordDef } from '../../../domain/maintenance/demo';

const day = (offset: number): { $days: number } => ({ $days: offset });
const ref = (id: string): { $ref: string } => ({ $ref: id });
const cents = (amount: number): number => Math.round(amount * 100);

const suppliers: DemoRecordDef[] = [
  ['demo-supplier-a', '100234', 'Northwind Castings', 'Canada'],
  ['demo-supplier-b', '100871', 'Contoso Precision', 'United States'],
  ['demo-supplier-c', '101552', 'Fabrikam Machining', 'Mexico'],
].map(([id, number, name, country]) => ({ entity: 'supplier', values: { id, number, name, country, status: 'Active' } }));

const parts: DemoRecordDef[] = [
  ['demo-part-1', '0332417130', 'Bracket, oil pump'],
  ['demo-part-2', '3072215-01', 'Housing, gearbox'],
  ['demo-part-3', '3109874', 'Seal ring'],
  ['demo-part-4', '3245560', 'Tube assembly, fuel'],
].map(([id, number, description]) => ({ entity: 'part', values: { id, number, description, status: 'Active' } }));

const employees: DemoRecordDef[] = [
  ['demo-employee-1', 'E1001', 'Alex', 'Martin', 'Transition'],
  ['demo-employee-2', 'E1002', 'Sam', 'Tremblay', 'Engineering'],
  ['demo-employee-3', 'E1003', 'Robin', 'Gagnon', 'Quality'],
].map(([id, number, firstName, lastName, department]) => ({
  entity: 'employee',
  values: { id, number, firstName, lastName, email: `${firstName!.toLowerCase()}.${lastName!.toLowerCase()}@example.com`, department, isActive: true },
}));

/** startOffset: days from today to the project start. */
const project = (id: string, number: string, name: string, startOffset: number): DemoRecordDef => ({
  entity: 'project',
  values: {
    id, number, name, description: 'Sample project of the demo workbook.', businessUnit: 'Demo',
    startDate: day(startOffset - 60), endDate: day(startOffset + 420), budgetCurrency: 'USD',
    status: 'ACTIVE', phase: 'INITIATING', gwtGateStatus: 'NOT_STARTED',
  },
});

const coordinator = (id: string, projectId: string, employeeId: string, employeeNumber: string): DemoRecordDef => ({
  entity: 'assignment',
  values: {
    id, project: ref(projectId), role: { $find: { entity: 'role', field: 'code', value: 'PROJECT_COORDINATOR' } },
    employee: ref(employeeId), employeeNumber, isPrimary: true,
  },
});

interface Line { rank: number; project: [id: string, number: string, name: string]; part: [id: string, number: string]; current: string; future: string; costs: [number, number] }

const SUPPLIER: Record<string, [number: string, name: string]> = {
  'demo-supplier-a': ['100234', 'Northwind Castings'],
  'demo-supplier-b': ['100871', 'Contoso Precision'],
  'demo-supplier-c': ['101552', 'Fabrikam Machining'],
};
const GEARBOX: Line['project'] = ['demo-project-1', 'DEMO-001', 'Demo - Gearbox resourcing'];
const FUEL: Line['project'] = ['demo-project-2', 'DEMO-002', 'Demo - Fuel system resourcing'];
const LINES: Line[] = [
  { rank: 1, project: GEARBOX, part: ['demo-part-1', '0332417130'], current: 'demo-supplier-a', future: 'demo-supplier-b', costs: [41.5, 38.2] },
  { rank: 2, project: GEARBOX, part: ['demo-part-2', '3072215-01'], current: 'demo-supplier-a', future: 'demo-supplier-c', costs: [1250, 1180] },
  { rank: 3, project: FUEL, part: ['demo-part-3', '3109874'], current: 'demo-supplier-b', future: 'demo-supplier-c', costs: [3.1, 2.75] },
  { rank: 4, project: FUEL, part: ['demo-part-4', '3245560'], current: 'demo-supplier-c', future: 'demo-supplier-b', costs: [212, 199.5] },
];

const sourcing = (line: Line, role: 'CURRENT' | 'FUTURE'): DemoRecordDef => {
  const supplier = role === 'CURRENT' ? line.current : line.future;
  return {
    entity: 'sourcing',
    values: {
      id: `demo-sourcing-${line.rank}-${role.toLowerCase()}`, transition: ref(`demo-transition-${line.rank}`), role, supplier: ref(supplier),
      supplierNumber: SUPPLIER[supplier]![0], supplierName: SUPPLIER[supplier]![1], materialSupplyMode: role === 'CURRENT' ? 'VSM' : 'USM',
      unitCost: cents(role === 'CURRENT' ? line.costs[0] : line.costs[1]), currency: 'USD',
    },
  };
};

const transitions: DemoRecordDef[] = LINES.flatMap((line) => [
  {
    entity: 'transition',
    values: {
      id: `demo-transition-${line.rank}`, project: ref(line.project[0]), part: ref(line.part[0]), projectNumber: line.project[1],
      projectName: line.project[2], partNumber: line.part[1], status: 'OPEN', comments: 'Demo transition.',
    },
  },
  sourcing(line, 'CURRENT'), sourcing(line, 'FUTURE'),
]);

const activity = (id: string, type: string, projectId: string, due: number, more: Record<string, unknown> = {}): DemoRecordDef => ({
  entity: 'activity', values: { id, type, project: ref(projectId), forecastedCompletionDate: day(due), ...more },
});

/** Project steps: Source Selection (closed) and Gate A; part steps: DVP and FAIR Validation, later for each PN Level. */
const activities: DemoRecordDef[] = [
  ...[GEARBOX, FUEL].flatMap(([id], index) => [
    activity(`demo-activity-p${index + 1}-source`, 'INIT_SOURCE_SELECTION', id, -45, { status: 'COMPLETED', completedOn: day(0) }),
    activity(`demo-activity-p${index + 1}-gate-a`, 'LAUNCH_GATE_A', id, 20),
  ]),
  ...LINES.flatMap((line) => [
    activity(`demo-activity-t${line.rank}-dvp`, 'DEV_DVP', line.project[0], 10 + 7 * line.rank, {
      transition: ref(`demo-transition-${line.rank}`),
      // The forecast comes from the cost of the activity (V-219): 13 500 on the first two.
      ...(line.rank <= 2 ? { forecastedTotalCost: cents(13500), expenseCategory: 'SUBSTANTIATION', currency: 'USD' } : {}),
    }),
    activity(`demo-activity-t${line.rank}-fair`, 'SUBSTANTIATION_FAIR_VALIDATION', line.project[0], 90 + 14 * line.rank, {
      transition: ref(`demo-transition-${line.rank}`),
    }),
  ]),
];

export const trackerDemo: DemoDef = {
  summary: 'Sample data: 2 projects, 4 parts, 3 suppliers, 4 PN Levels with their sourcing lines, 3 employees.',
  warning: 'The names and numbers are fictitious: use it to try things, never as a working file.',
  suffixed: { project: ['number', 'name'], part: ['number'], supplier: ['number'], employee: ['number'] },
  records: [
    ...suppliers, ...parts, ...employees,
    project(...GEARBOX, 0), project(...FUEL, 30),
    coordinator('demo-assignment-1', GEARBOX[0], 'demo-employee-1', 'E1001'),
    coordinator('demo-assignment-2', FUEL[0], 'demo-employee-2', 'E1002'),
    ...transitions, ...activities,
  ],
  // F-APP-04, V-223: the baseline of the projects is taken from the forecast as a draft, left to approve.
  steps: ['budget.versions.draft'],
};
