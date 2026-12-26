// The Getting Started guide of the Tracker (Dom_Guide, Dom_GuideSuppliers,
// Dom_GuideEce, Dom_GuideDates): its eleven pages in the order, with the
// conditions and the exact sentences of the original, as DATA for the generic
// guide engine — F-CFG-25..36, R-CFG-36, R-CFG-44, C-CFG-41..43. Data only.
import type { GuideOptions, GuideSentence, GuideStep, Metric } from '../../../domain/guide/model';

/** C-CFG-41: the address of the WATS report. */
export const WATS_REPORT_URL = 'https://webcon.pwc.ca/db/1/app/1050/report/392';
const GUIDE_COMMAND = 'Setup > Data Workbook > Getting Started...';
/** C-CFG-46: what the Schedule shows for an activity without a date. */
export const MISSING_WORD = 'Missing';
/** C-CFG-45: the project step a start date is proposed on. */
export const START_ANCHOR = 'LAUNCH_GATE_A';
/** C-CFG-48: a PN Level in one of these statuses is closed and receives nothing. */
export const CLOSED_LEVEL_STATUSES = ['COMPLETED', 'COMPLETE', 'CANCELLED', 'CANCELED'];
const SET_SUPPLIERS = 'Set suppliers...';
const START_DATE = 'Set a start date...';
const IMPORT_ECE = 'Import ECE...';
const EDIT_ECE = 'Edit ECE...';
const ECE_LATER = 'Import > From Excel > ECE Estimate';
const DATES_LATER = 'Schedule > Dates > Select Date..., then Schedule > Dates > Update Line > From Selected Date...';
const SET_TYPE = 'Set type...';

const OPEN = { field: 'status', op: 'notIn', value: CLOSED_LEVEL_STATUSES } as const;
const OPEN_PROJECT = { field: 'status', op: 'notIn', value: ['COMPLETED', 'CANCELLED'] } as const;
const UNTYPED = { field: 'substantiationType', op: 'empty' } as const;
const DATED = { field: 'forecastedCompletionDate', op: 'notEmpty' } as const;

/** R-CFG-44: the counts the pages and the Ready page speak of. */
export const guideMetrics: Record<string, Metric> = {
  projects: { entity: 'project' },
  parts: { entity: 'part' },
  levels: { entity: 'transition' },
  activities: { entity: 'activity' },
  dated: { entity: 'activity', where: [DATED] },
  missing: { entity: 'activity', where: [{ field: 'forecastedCompletionDate', op: 'empty' }] },
  untypedServed: { entity: 'transition', where: [OPEN, UNTYPED], with: { entity: 'activity', field: 'transition' } },
  untypedWaiting: { entity: 'transition', where: [OPEN, UNTYPED], without: { entity: 'activity', field: 'transition' } },
  noSupplierLevels: { entity: 'transition', where: [OPEN], without: { entity: 'sourcing', field: 'transition' } },
  bareProjects: { entity: 'project', where: [OPEN_PROJECT], without: { entity: 'activity', field: 'project' } },
  noEceProjects: { entity: 'project', without: { entity: 'eceEntry', field: 'project', by: 'number' } },
  undatedProjects: { entity: 'project', where: [OPEN_PROJECT], without: { entity: 'activity', field: 'project', where: [DATED, OPEN] } },
};

const some = (metric: string) => ({ metric } as const);
const none = (metric: string) => ({ metric, op: 'eq', value: 0 } as const);
const WATS = { answer: 'source', is: 'WATS' } as const;
const dash = '\u2014';

/** C-CFG-44: what each delivered Substantiation Type receives (Dom_GuideLevels.TypeSentence), in the order of the list. */
export const SUBSTANTIATION_SENTENCES: ReadonlyArray<readonly [string, string]> = [
  ['CR', 'full substantiation at the new supplier: development, the substantiation tests, FAIR and takeover'],
  ['CRAM', 'reduced substantiation: development, a side-by-side test, FAIR and takeover'],
  ['MD-CRAM', 'reduced substantiation: development, a side-by-side test, FAIR and takeover'],
  ['QS', 'takeover without new substantiation tests: development checks, PPAP, takeover and the buyer checklist'],
  ['MID-TRACK', 'no activities of its own: the common activities only'],
  ['REMOVED', 'the part is taken out of the transfer: the common activities only'],
  ['REJECT', 'the transfer of this part is refused: the common activities only'],
  ['LLS-NPI-MRP', 'no activities of its own: the common activities only'],
];

/** The help box of the PN Levels step (Dom_GuideLevels.TypesHelp, without the counts of a template). */
const LEVEL_TYPES_HELP = [
  'Substantiation Types:',
  ...SUBSTANTIATION_SENTENCES.map(([type, sentence]) => `${type} - ${sentence}`),
  '(blank) - not sure? The common activities only; set the type later.',
].join('\n');

/** R-CFG-36: the pages, in the order of Dom_Guide.NextStep and BackStep. */
/** Dom_GuideLevels.MissingForLevels: a PN Level needs a project and a part; what is missing, and where to go. */
const LEVELS_MISSING: GuideSentence[] = [
  { when: { all: [none('projects'), none('parts')] }, text: 'No project and no part yet: click < Back to add them.' },
  { when: none('projects'), text: 'No project yet: click < Back twice to add one at Projects.' },
  { when: none('parts'), text: 'No part yet: click < Back to add one at Parts.' },
];

const steps: GuideStep[] = [
  {
    id: 'welcome', name: 'Welcome', stage: 'start', title: "Let's set up your first project",
    text: `This guide walks you through the first things your tracker needs: your project, its parts and PN Levels, from a WATS report or by hand, then their activities and dates. You can stop at any time: everything you create stays, and you can come back with ${GUIDE_COMMAND}`,
    items: [
      '1. Your project: its number and name.', '2. Its parts: the part numbers that move.',
      '3. Its PN Levels: each part in the project, with its Substantiation Type.', '4. Their suppliers, current and future, if you know them.',
      '5. The templates: the activities each PN Level needs.', '6. Their ECE estimate, if you have the file.',
      '7. The dates: the lead times, then a start date if you know one.',
    ],
    help: 'No need to know everything now. Every value can be changed later in the Schedule or in the forms.',
    next: [{ to: 'source' }], nextCaption: [{ text: 'Start >' }], closeCaption: 'Not now',
  },
  {
    id: 'source', name: 'Source', stage: 'start', title: 'Do you have a WATS report for your project?',
    text: 'A WATS report already lists your parts and their suppliers. Importing it creates the project, the parts and the PN Levels for you.',
    ask: {
      key: 'source', fallback: 'MANUAL',
      choices: [
        { value: 'WATS', label: 'Yes, I have a WATS report (or can download one)', detail: 'Fastest: the guide shows you where to get it, then imports it.' },
        { value: 'MANUAL', label: "No, I'll enter my project by hand", detail: 'You type the project, its parts and its PN Levels. Good for a few parts.' },
        { value: 'UNSURE', label: "I'm not sure", detail: 'WATS is the tool the transition reports come from. Ask your project leader; meanwhile, enter by hand.' },
      ],
    },
    next: [{ to: 'wats', when: WATS }, { to: 'projects' }], back: [{ to: 'welcome', when: { visited: 'welcome' } }], nextCaption: [{ text: 'Next >' }],
  },
  {
    id: 'wats', name: 'WATS report', stage: 'start', title: 'Get your WATS report, then import it',
    items: [
      `1. Open the WATS report: ${WATS_REPORT_URL}`, '2. Filter it: select the projects to import.',
      '3. Click Export to Excel and save the file on your computer.', '4. Click Import from WATS... below and pick that file.',
    ],
    // C-CFG-42: the columns the report must hold at least.
    help: 'The report must hold at least: Instance number, Project Name, Part Number, Description, and the current and future supplier (name and code). The import checks it and says what is missing.',
    actions: [{ id: 'importWats', label: 'Import from WATS...', command: 'imports.open', args: { profile: 'wats' }, writes: true, flag: 'imported' }],
    next: [{ to: 'projects' }], back: [{ to: 'source' }],
    nextCaption: [{ text: 'Next: {step} >', when: { flag: 'imported' } }, { text: 'Skip, enter by hand >' }],
  },
  {
    id: 'projects', name: 'Projects', stage: 'projects', title: `Step 1 ${dash} Projects`,
    text: 'A project is the transfer you follow: one number, one name. Add one, or several if you follow more than one.',
    help: 'Tip. Use the project number of your organization (e.g. the WATS instance number). It cannot be changed afterwards.',
    required: ['Project Number', 'Project Name'],
    list: { entity: 'project', columns: ['number', 'name', 'type', 'phaseTemplate', 'milestoneTemplate'], empty: 'No project yet: click Add project...', noun: 'project', nounPlural: 'projects' },
    actions: [{ id: 'add', label: 'Add project...', command: 'record.add', writes: true }],
    done: some('projects'), next: [{ to: 'parts' }], back: [{ to: 'wats', when: WATS }, { to: 'source' }],
  },
  {
    id: 'parts', name: 'Parts', stage: 'parts', title: `Step 2 ${dash} Parts`,
    text: 'The part numbers that move to the new supplier. A part can be used by several projects.',
    help: 'Many parts? Copy two columns from Excel (number, description), then Paste a list...: one part per line; the parts already in the tracker are skipped and named.',
    required: ['Part Number', 'Part Description'],
    list: { entity: 'part', columns: ['number', 'description'], empty: 'No part yet: click Add part... or Paste a list...', noun: 'part', nounPlural: 'parts' },
    actions: [
      { id: 'add', label: 'Add part...', command: 'record.add', writes: true },
      { id: 'paste', label: 'Paste a list...', command: 'referentials.paste', writes: true },
    ],
    done: some('parts'), next: [{ to: 'levels' }], back: [{ to: 'projects' }],
  },
  {
    id: 'levels', name: 'PN Levels', stage: 'levels', title: `Step 3 ${dash} PN Levels`,
    // The page has one list and two buttons where the workbook had two panes: its instructions say so (Dom_Guide.StepText, reworded).
    text: 'A PN Level is a part in a project. Each part needs a project and a Substantiation Type.\n1. Select PN Levels in the list, then Set type... gives them their type.   2. Add gives a project the parts in no project yet.\nCtrl+click or Shift+click selects several rows.',
    auto: 'lines',
    help: LEVEL_TYPES_HELP,
    required: ['Project', 'Part(s)'],
    list: { entity: 'transition', columns: ['projectNumber', 'partNumber', 'substantiationType', 'status'], empty: 'No PN Level yet: click Add to give a project its parts.', emptyWhen: LEVELS_MISSING, noun: 'PN Level', nounPlural: 'PN Levels' },
    actions: [
      { id: 'add', label: 'Add', command: 'guide.lines', writes: true, note: 'Adds the parts that are in no project yet to a project.' },
      // F-SCH-40: the Substantiation Type of the PN Levels selected, in one gesture.
      { id: 'setType', label: 'Set type...', command: 'work.subset', writes: true, selectFirst: 'Select one or several PN Levels in the list first, then Set type...' },
    ],
    done: some('levels'), next: [{ to: 'suppliers' }], back: [{ to: 'parts' }],
  },
  {
    id: 'suppliers', name: 'Suppliers', stage: 'suppliers', title: `Step 4 ${dash} Suppliers (optional)`, optional: true,
    text: `Optional: where each PN Level is made today (Current) and where it moves (Future).\n1. Select one or several PN Levels: Ctrl+click, Shift+click; Search narrows the list.\n2. ${SET_SUPPLIERS} gives them all the same suppliers.`,
    help: 'No supplier yet? Click Next: you can set them later with Suppliers... on the PN Level Schedule (right-click a PN Level), where costs, plant and currency are entered too.',
    list: { entity: 'transition', columns: ['partNumber', 'currentSupplierName', 'futureSupplierName'], empty: 'No PN Level yet: click < Back to add them at PN Levels.', noun: 'PN Level', nounPlural: 'PN Levels' },
    actions: [
      { id: 'setSuppliers', label: SET_SUPPLIERS, command: 'guide.suppliers', writes: true, selectFirst: `Select one or several PN Levels in the list first, then ${SET_SUPPLIERS}` },
      { id: 'newSupplier', label: 'New supplier...', command: 'record.add', args: { entity: 'supplier' }, writes: true },
    ],
    done: { all: [some('levels'), none('noSupplierLevels')] }, next: [{ to: 'templates' }], back: [{ to: 'levels' }],
  },
  {
    id: 'templates', name: 'Templates', stage: 'templates', title: `Step 5 ${dash} Templates and activities`,
    text: 'Templates hold the standard activities. Each project has its own: select a project, check what its PN Levels will receive, then create its activities, or those of all projects at once.',
    list: { entity: 'project', columns: ['number', 'phaseTemplate', 'milestoneTemplate'], empty: 'No project yet: go back to Projects.', noun: 'project', nounPlural: 'projects' },
    actions: [{ id: 'templates', label: 'Templates of the projects...', command: 'templates.guide', writes: true }],
    done: { all: [some('projects'), none('bareProjects')] }, next: [{ to: 'ece' }], back: [{ to: 'suppliers' }],
  },
  {
    id: 'ece', name: 'ECE', stage: 'ece', title: `Step 6 ${dash} ECE estimate (optional)`, optional: true,
    text: `Optional: the ECE estimate of a project gives its activities their estimated hours and cost, one row per ECE file imported. Select a project, then ${IMPORT_ECE}: the usual ECE import opens on that project. ${EDIT_ECE} opens the file selected again from the tracker, to change its mappings.`,
    help: `Several ECE files can be imported for one project, one after the other: each keeps its row (the import asks whether a new file updates one of them or adds to them). No ECE file yet? Click Next: you can import it later with ${ECE_LATER}.`,
    // R-CFG-45 (Set_GuideEce.EceRows): one row per ECE file imported of each living project (Project, ECE file, Rows, Estimated cost,
    // Imported On), one row "none" for a project without file - read from the ECE rows by the imports feature.
    list: { entity: 'project', source: 'imports.estimateFiles', sourceArgs: { spec: 'ece-estimate' }, empty: 'No project yet: go back to Projects.', noun: 'project', nounPlural: 'projects' },
    actions: [
      { id: 'importEce', label: IMPORT_ECE, command: 'imports.estimate.ece-estimate', writes: true, selectFirst: `Select a project in the list first, then ${IMPORT_ECE}` },
      // V-297, V-311: Edit ECE... on the file of the row selected; greyed, with its note, on a row without file.
      {
        id: 'editEce', label: EDIT_ECE, command: 'imports.estimate.ece-estimate.edit', writes: true, selectFirst: `Select a project in the list first, then ${IMPORT_ECE}`,
        part: { selectFirst: `Select the row of an imported ECE file first, then ${EDIT_ECE} (a project without ECE file has nothing to edit: ${IMPORT_ECE}).`, note: 'No ECE file in this row: nothing to edit.' },
      },
    ],
    done: { all: [some('projects'), none('noEceProjects')] }, next: [{ to: 'dates' }], back: [{ to: 'templates' }],
  },
  {
    id: 'dates', name: 'Dates', stage: 'dates', title: `Step 7 ${dash} Dates and lead times`,
    text: `Project by project: check the lead times, then give a start date if you know one. No date yet? Go on: the Schedule shows ${MISSING_WORD} until you date it.`,
    help: `No date yet? Go on: the Schedule is ready but shows ${MISSING_WORD}. Date it later: select an activity cell in the Schedule, then ${DATES_LATER}`,
    list: { entity: 'project', columns: ['number', 'name'], empty: 'No project yet: go back to Projects.', noun: 'project', nounPlural: 'projects' },
    actions: [{ id: 'dates', label: `Edit lead time... / ${START_DATE}`, command: 'guide.dates', writes: true }],
    done: { all: [some('projects'), none('undatedProjects')] }, optional: true, next: [{ to: 'ready' }], back: [{ to: 'ece' }],
  },
  {
    id: 'ready', name: 'Ready', stage: 'ready', title: 'Your Schedule is ready',
    help: `Save the tracker (Ctrl+S) to keep your work. The guide stays in ${GUIDE_COMMAND}`,
    summary: [
      { text: 'Your tracker holds {projects} project(s), {levels} PN Level(s) and no activity yet.', when: none('activities') },
      { text: `Your tracker holds {projects} project(s), {levels} PN Level(s) and {activities} activity(ies): {dated} dated, {missing} ${MISSING_WORD}.`, when: some('activities') },
      // Dom_GuideDates.ReadyText: the text under the summary.
      { text: 'Everything is in the Schedule. From here you work there: update a status, enter a date, add a comment.' },
    ],
    remainingHeading: 'What is left:',
    remaining: [
      { when: some('untypedServed'), text: `{untypedServed} PN Level(s) have no Substantiation Type: they received the common activities only. Set it at the PN Levels step (${SET_TYPE}), then at the Templates step select the project and Create for it again (or Create for all).` },
      { when: some('untypedWaiting'), text: `{untypedWaiting} PN Level(s) have no Substantiation Type: they will receive the common activities only when you create the activities. Set it first at the PN Levels step (${SET_TYPE}).` },
      { when: some('noSupplierLevels'), text: `{noSupplierLevels} PN Level(s) have no supplier yet (optional): Suppliers step, ${SET_SUPPLIERS}, or later Suppliers... on the PN Level Schedule (right-click a PN Level).` },
      { when: some('bareProjects'), text: '{bareProjects} project(s) have no activity yet: at the Templates step, select one, then Create for it, or Create for all (every open project at once).' },
      { when: some('noEceProjects'), text: `{noEceProjects} project(s) have no ECE estimate yet (optional): ECE step, ${IMPORT_ECE}, or later ${ECE_LATER}.` },
      { when: some('undatedProjects'), text: `{undatedProjects} project(s) have no date yet (optional): their Schedule shows ${MISSING_WORD}. Dates step, ${START_DATE}, or later ${DATES_LATER}` },
    ],
    // Set_GuideDates.AddReadyStep: the two Schedules (V-311: each greyed while there is no project to show).
    actions: [
      { id: 'openSchedule', label: 'Open Project Schedule', command: 'nav.projects', closes: true, note: 'Closes the guide and shows your projects.' },
      { id: 'openLevelSchedule', label: 'Open PN Level Schedule', command: 'menu.Smx_OpenPartSchedule', closes: true, note: 'Closes the guide and shows your PN Levels.' },
    ],
    back: [{ to: 'dates' }], closeCaption: 'Close',
  },
];

export const guideFeature: GuideOptions & { lines: unknown; dates: unknown } = {
  title: 'Getting Started',
  // C-CFG-43: the nine stages of the ribbon.
  stages: [
    { id: 'start', label: 'Start' }, { id: 'projects', label: 'Projects' }, { id: 'parts', label: 'Parts' }, { id: 'levels', label: 'PN Levels' },
    { id: 'suppliers', label: 'Suppliers' }, { id: 'templates', label: 'Templates' }, { id: 'ece', label: 'ECE' }, { id: 'dates', label: 'Dates' }, { id: 'ready', label: 'Ready' },
  ],
  steps,
  // Dom_Guide.FirstStep: Welcome on a tracker without project, else Source (without Back).
  first: [{ to: 'source', when: some('projects') }, { to: 'welcome' }],
  again: { step: 'source', label: 'Add another project' },
  metrics: guideMetrics,
  startQuestion: 'Start the Getting Started guide? It walks you through your first project, step by step.',
  // F-SCH-28: the PN Levels created from the parts no project uses yet.
  lines: { entity: 'transition', parent: 'project', subject: 'part', status: 'status', closedStatuses: CLOSED_LEVEL_STATUSES },
  // F-SCH-23: the anchor proposed for a start date, and the word of an undated activity.
  dates: { anchor: START_ANCHOR, missingWord: MISSING_WORD },
};

/** The wording of the Tracker over the captions of the engine (Dom_Guide, Dom_GuideLists, Dom_GuideDates). */
export const guideLabels: Record<string, string> = {
  // The dates window of the guide names the activities of the Tracker (the engine says "item").
  'guide.dates.summary': 'Open activities: {items}. Start date: {start}.',
  'guide.dates.col.item': 'Activity',
  'guide.dates.leadNote': 'For the activities ticked, in this project only. Blank: back to the default of the type. The dates are not recalculated.',
  'guide.dates.leadSaved': 'Lead time written on {count} activity(ies). Dates are not recalculated.',
  'guide.dates.started': 'Start date written on {dated} activity(ies); {count} date(s) calculated.',
  // Dom_GuideLevels.AutoCreatedText.
  'guide.lines.auto_one': "1 PN Level created for {project}: remove it if it doesn't belong.",
  'guide.lines.auto_other': "{count} PN Levels created for {project}: remove those that don't belong.",
  'guide.open': 'Getting Started...',
  'guide.nextTo': 'Next: {step} >',
  'guide.back': '< Back',
  'guide.close': 'Close guide',
  'guide.readOnly': 'Read-only tracker: nothing can be changed here.',
  'guide.list.nothingNew': 'Nothing new yet. Show all to see the {count} existing {items}.',
  'guide.list.nothingNewOne': 'Nothing new yet. Show all to see the existing {item}.',
  'guide.list.noMatch': "No {item} matches '{text}'.",
  'guide.list.noNewMatch': "No new {item} matches '{text}'. Show all to search them all.",
  'guide.dates.editLead': 'Edit lead time...',
  'guide.dates.lead': 'Lead time (days)',
  // Dom_GuideDates.LeadTypesText: the first line of the form Lead time for several types.
  'guide.dates.leadTypes': '{count} activities of {project}: {names}',
  'guide.dates.leadTypesMore': ' and {count} more',
  'guide.dates.anchor': 'Start from (anchor activity)',
  'guide.dates.date': 'Its date (Forecasted Completion Date)',
  'guide.dates.calculate': 'Calculate dates',
  'guide.dates.leadProblem': 'The lead time is a whole number of days, 0 or more (blank: the default of the activity type).\n\nNothing was saved.',
  'guide.dates.none': 'No open activity of a known type: create them at Templates (< Back).',
};
