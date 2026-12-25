// The ECE estimate of the Tracker ("From ECE", Imp_Ece*) as data: the labels,
// words, categories and tolerances that read its sheet (C-IMP-14..22), and the
// profile that brings estimate lines into the ECE entries of a project.
import type { EstimateLayout } from '../../../domain/imports/estimate';
import type { AttributeSetup, TypeSeedSetup } from '../../../domain/imports/estimate-seed';
import type { EstimateImportSpec } from '../../../domain/imports/estimate-spec';
import type { ImportProfileSpec } from '../../../domain/imports/profile';
import { ECE_TEXTS } from './imports-ece-texts';

export const COST = { labour: 'Labour', directServices: 'Direct services', material: 'Material', tooling: 'Tooling', information: 'Information' } as const;
/** C-IMP-20: Labour + Direct services + Material, without Tooling. */
export const TOTAL_ENGINEERING = 'Engineering total';

export const eceLayout: EstimateLayout = {
  // C-IMP-14
  markers: {
    parts: 'Part number', headerScanRows: 60, topHeaders: ['Total rate / hr', 'Total cost per P/N', 'Total hours per P/N'],
    partsEnd: 'Test repeats', workStart: 'Total cost per dept', comments: ['Comments', 'Comment'],
  },
  // C-IMP-15
  amountCategories: { MATERIAL: COST.material, TOOLING: COST.tooling },
  attributeCategories: ['INFORMATION'],
  genericCategories: ['GENERIC ACTIVITIES'],
  // C-IMP-16
  totalFunctions: ['SUM(', 'SUMIF(', 'SUMIFS(', 'SUMPRODUCT(', 'SUBTOTAL(', 'AGGREGATE('],
  // C-IMP-17
  workEnd: { prefixes: ['HOURS FOR ', 'COST FOR ', 'ESTIMATE'], words: ['TOTAL'], exact: ['DIRECT SERVICES', 'MATERIAL'] },
  sections: { 'DIRECT SERVICES': COST.directServices, 'DIRECT SERVICE': COST.directServices, MATERIAL: COST.material, MATERIALS: COST.material },
  // C-IMP-18
  generalWords: [
    'GENERAL', 'GENERALE', 'GENERAUX', 'GENERIC', 'ALL', 'TOUS', 'TOUTES', 'TOUTES_LES_PIECES', 'GLOBAL', 'GLOBALE', 'PROJECT', 'PROJET', 'COMMON', 'COMMUN', 'COMMUNE',
    'N_A', 'NA', 'ALL_PART', 'ALL_PARTS', 'ALL_P_N', 'ALL_PN', 'ALL_PNS', 'WHOLE_PROJECT',
  ],
  endPunctuation: '.:;,!?',
  // C-IMP-19
  costs: { hours: COST.labour, nothing: COST.information, amounts: [COST.directServices, COST.material, COST.tooling] },
  // C-IMP-20
  fileTotals: {
    'ESTIMATES TOTAL COST': COST.labour, 'ESTIMATE TOTAL COST': COST.labour,
    'TOTAL DIRECT SERVICES COST': COST.directServices, 'TOTAL DIRECT SERVICE COST': COST.directServices,
    'TOTAL MATERIAL COST': COST.material, 'TOTAL MATERIALS COST': COST.material,
    'ENGINEERING TOTAL COST': TOTAL_ENGINEERING,
  },
  totalTolerance: 1, // C-IMP-21
  sameTolerance: 0.000001, // C-IMP-22
};

/**
 * F-IMP-04, F-IMP-11: estimate lines, one per row (project, part, ECE category and type, work, hours, rate
 * or amount), brought into the ECE entries of the project. R-IMP-38: a line is its folder, its project,
 * its part, its column and its work; the boxes are Add (create) and Replace (C-IMP-25), nothing is removed.
 */
/** C-IMP-27: the starting values of an activity type created from a column of the estimate. */
export const eceTypeSeed: TypeSeedSetup = {
  categories: ['SUBSTANTIATION', 'QUALITY', 'TRAVEL_EXPENSES', 'TOOLING', 'RAW_MATERIALS', 'ENGINEERING', 'OTHER'],
  other: 'OTHER',
  byCost: { [COST.labour]: 'SUBSTANTIATION', [COST.tooling]: 'TOOLING', [COST.material]: 'RAW_MATERIALS' },
  silentCost: COST.information,
  noStage: 'NONE',
  projectWord: 'Project',
};

/** C-IMP-23: the Information columns of the estimate and the field each one feeds, by the words of its title. */
export const eceInformation: AttributeSetup = {
  spellings: [['P/N', ' PN '], ['P / N', ' PN '], ['H/W', ' HW '], ["REQ'D", ' REQUIRED ']],
  dropped: ['OF', 'THE', 'A', 'AN', 'FOR', 'IN', 'NUMBER', 'NO', 'NB', 'NBR', 'PIECE', 'PIECES', 'PCS', 'PC', 'Y', 'N', 'YES'],
  canonical: {
    HARDWARE: 'HW', QUANTITY: 'QTY', QTE: 'QTY', COMMENTS: 'COMMENT', REQUIRE: 'REQUIRED', REQ: 'REQUIRED', REQUESTS: 'REQUEST', PART: 'PN',
  },
  targets: {
    'HW NEW QTY': { entity: 'transition', field: 'eceQtyNewHardware', number: true },
    'HW OLD QTY': { entity: 'transition', field: 'eceQtyOldHardware', number: true },
    CRAM: { entity: 'transition', field: 'eceChangeRequest' },
    'CHANGE REQUEST': { entity: 'transition', field: 'eceChangeRequest' },
    'CHANGE CRAM REQUEST': { entity: 'transition', field: 'eceChangeRequest' },
    'NEW PN REQUIRED': { entity: 'transition', field: 'eceNewPartRequired' },
    'CONSUMED MATERIAL': { entity: 'transition', field: 'eceConsumedMaterialQty', number: true },
    'CONSUMED MATERIAL QTY': { entity: 'transition', field: 'eceConsumedMaterialQty', number: true },
    COMMENT: { entity: 'transition', field: 'eceComments' },
    'DESCRIPTION PN': { entity: 'part', field: 'description' },
  },
};

export const eceProfile: ImportProfileSpec = {
  id: 'ece',
  label: 'From ECE',
  description: 'Estimate lines of an ECE, one per row: the cross table of an ECE workbook is first laid flat (part, category, type, work, hours, rate, amount).',
  formats: ['xlsx', 'csv', 'tsv', 'paste'],
  columns: [
    { key: 'project', label: 'Project Number', required: true, read: 'code', requiredValue: 'Project Number is required.' },
    { key: 'dossier', label: 'ECE Dossier', headers: ['Source File', 'Folder'], required: true, read: 'text', requiredValue: 'An ECE dossier is required.' },
    { key: 'part', label: 'Part Number', read: 'code' },
    { key: 'category', label: 'ECE Category', required: true, read: 'text', requiredValue: 'ECE Category is required.' },
    { key: 'type', label: 'ECE Type', required: true, read: 'text', requiredValue: 'ECE Type is required.' },
    { key: 'workCategory', label: 'Work Category', read: 'text' },
    { key: 'workType', label: 'Work Type', read: 'text' },
    { key: 'hours', label: 'Hours' },
    { key: 'rate', label: 'Cost per hour', headers: ['Rate'] },
    { key: 'value', label: 'Value', headers: ['Amount'] },
    { key: 'costCategory', label: 'Cost Category' },
    { key: 'activityType', label: 'Activity Type', read: 'text' },
  ],
  targets: [
    { key: 'project', entity: 'project', label: 'Project', create: false, update: false, required: true, match: [{ field: 'number', column: 'project' }], fields: [], summary: '' },
    {
      key: 'line', entity: 'eceEntry', label: 'ECE line', labelPlural: 'ECE lines',
      match: [
        { field: 'dossier', column: 'dossier' }, { field: 'project', target: 'project', silent: true }, { field: 'partNumber', column: 'part', optional: true },
        { field: 'eceCategory', column: 'category' }, { field: 'eceType', column: 'type' },
        { field: 'workCategory', column: 'workCategory', optional: true }, { field: 'workType', column: 'workType', optional: true },
      ],
      // C-IMP-26: the scope the Tracker writes.
      constants: { scope: 'LEGACY' },
      stamps: ['importedOn'],
      fields: [
        { field: 'sourceFile', column: 'dossier', createOnly: true },
        { field: 'hours', column: 'hours' }, { field: 'costPerHour', column: 'rate' }, { field: 'value', column: 'value' },
        { field: 'costCategory', column: 'costCategory', list: {} }, { field: 'activityType', column: 'activityType' },
      ],
      summary: 'Rows added: {created} -- existing replaced: {completed}, unchanged: {unchanged}',
    },
  ],
  choices: { create: true, fill: true, replace: false, clear: false }, // C-IMP-25: Add checked, Replace not
  choiceNames: { create: 'Add', fill: 'Fill', replace: 'Replace', clear: 'Clear' },
  gesture: 'Import from ECE',
  messages: {
    UNKNOWN_RECORD: '{label} is not in the tracker: an estimate is imported into an existing project.',
    TITLE_OK: 'ECE Import Completed',
    TITLE_REJECTIONS: 'ECE Import Completed with Rejections',
  },
};

/**
 * F-IMP-04..13: the ECE estimate workbook, read by its layout and imported in five steps. Where what it reads goes:
 * the rows in the ECE entries of the project, the estimate on the activity of each PN Level (or of the project),
 * the Information on the PN Levels and the parts, the comments in the ECE Comments of the project, the folder
 * among its documents, the mapping of each column in the rules remembered (C-IMP-24, C-IMP-26).
 */
export const eceEstimate: EstimateImportSpec = {
  id: 'ece-estimate',
  label: 'ECE Estimate',
  description: 'The ECE estimate workbook of a project: its activity columns, its parts table, its work table and its amount tables, imported step by step.',
  layout: eceLayout,
  attributes: eceInformation,
  seed: eceTypeSeed,
  generatedPrefix: 'Empty activity [',
  source: 'ECE',
  defaultScope: 'LEGACY',
  totals: { [TOTAL_ENGINEERING]: [COST.labour, COST.directServices, COST.material] },
  outsideTotals: [COST.tooling],
  maxText: 32767, // C-IMP-28
  cutMark: ' (cut)',
  messages: ECE_TEXTS,
  gesture: 'Import ECE Estimate',
  model: {
    project: { entity: 'project', number: 'number', name: 'name', comments: 'eceComments', currency: 'budgetCurrency' },
    level: { entity: 'transition', project: 'project', part: 'part', partEntity: 'part', partNumber: 'number', status: 'status' },
    type: {
      entity: 'activityType', name: 'name', active: 'isActive', level: 'level', projectLevel: 'PROJECT', partLevel: 'TRANSITION', category: 'defaultExpenseCategory',
      stage: 'stage', stageEntity: 'stage', stageName: 'name',
    },
    item: {
      entity: 'activity', type: 'type', project: 'project', level: 'transition', estimate: 'estimatedCost', cost: 'forecastedTotalCost', costSource: 'costSource',
      sourceType: 'sourceType', sourceReference: 'sourceReference', currency: 'currency',
    },
    entry: {
      entity: 'eceEntry', project: 'project', part: 'partNumber', category: 'eceCategory', type: 'eceType', activity: 'activityType', workCategory: 'workCategory',
      workType: 'workType', hours: 'hours', rate: 'costPerHour', value: 'value', sourceFile: 'sourceFile', importedOn: 'importedOn', item: 'activity', folder: 'dossier',
      scope: 'scope', cost: 'costCategory',
    },
    memory: { entity: 'eceActivityMap', category: 'eceCategory', type: 'eceType', target: 'activityType' },
    reference: { entity: 'externalRef', kind: 'type', kindValue: 'ECE', number: 'number', status: 'status', statusValue: 'SUBMITTED', source: 'sourceType', project: 'project', document: 'documentPath' },
  },
};
