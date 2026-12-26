// The Tracker user guide, in English: first chapters (the tool on one screen,
// what changed since the Excel add-in, getting started, "I want to…"). The
// structure follows the user manual of the Tracker v2; the gestures are those
// of this application. Markdown subset of domain/help/markdown.ts.
import type { HelpTexts } from './types';

export const EN_START: HelpTexts = {
  'at-a-glance': {
    title: 'At a glance',
    body: `The **Project Tracker** follows **parts moving from one supplier to another**: who does what, by when, and what it costs. If you read one page, read this one.

## The six views

| View | It answers | You |
| --- | --- | --- |
| **Project Schedule** | where is each project? | **enter** dates and statuses |
| **PN Level Schedule** | where is each part? | **enter** dates and statuses |
| **Agenda** | what do I start with? | **read** a ranking by urgency, comment |
| **Gantt Chart** | what follows what, and what is slipping? | **read** the activities on a time axis |
| **Budget** | what does it cost? | **enter** amounts |
| **Budget Variance** | where are we against what was approved? | **read** |

Open a project, then pick a view in its tabs. The **Milestones** tab shows the state of the Quality approvals, **Activity Tree** and **WBS** the breakdown of the project, **Documents** and **Quotes** what is filed. Each tab has a **?** that opens its help; **F1** does the same from anywhere.

## The gestures that cover the essentials

| Gesture | Where |
| --- | --- |
| Create a project, a part, a supplier, a PN Level | **Create** in the top bar, or [All commands](cmd:shell.menu) → Home → Data |
| Create the activities of a part | Schedule → Activity → **Add Parts Activities**, or all at once with a Phase Template |
| Date an activity | type the date in its cell of a Schedule |
| Close an activity | type \`Completed\` in its cell |
| Enter an amount | type in an editable cell of the Budget |
| Undo your last change | **Ctrl+Z**, or the history in the top bar |
| Find a command | **Ctrl+K**, or **Alt+M** for the full menu |

## What surprises people most

1. **A project alone does not appear in the PN Level Schedule.** That view shows PN Levels: a part and a PN Level must exist before a row appears. The project alone already shows in the Project Schedule.
2. **Dates are never recalculated behind your back.** Update Line and Update All run when you ask, after a preview. Everything else on screen follows your changes at once: there is no Refresh button to remember.
3. **A cell that cannot be typed in says why.** Hover it, or try: the refusal names the rule. See [Q&A](help:troubleshooting).
4. **An approved baseline is never modified**: it is revised, which creates the next version.
5. **Delete hides, it never erases.** A deleted project, part, PN Level, activity or task leaves the views with what depends on it and its number stays taken; **Restore Deleted** brings it back.

## Where to go next

- New here: [Getting started](help:getting-started).
- Coming from the Excel add-in: [What changed since Excel](help:excel-changes).
- Looking for one gesture: [I want to…](help:use-cases).
- A word you do not know: [Glossary](help:glossary).`,
  },
  'excel-changes': {
    title: 'What changed since Excel',
    body: `This application does what the Excel add-in did, with the same words, the same rules and the same messages; the [Glossary](help:glossary) explains the words. What follows is what works differently because it is no longer a workbook.

## What you no longer do

| In Excel | Here |
| --- | --- |
| Install the add-in, trust the macros, open the data workbook | Open one file in the browser. Nothing to install, no network needed. |
| Save with Ctrl+S, AutoSave off | Every change is saved when you make it; the top bar says **Saved**. Ctrl+S saves a copy of the workspace to a file. |
| Click **Refresh** after an import or a change made elsewhere | The views follow the data by themselves. Only the date calculations (Update Line, Update All) stay manual. |
| Rebuild Workbook, Show / Hide Data Sheets | **Verify** and **Rebuild** still exist (Setup → Tracker); the stored tables are read in the developer tools, never edited by hand. |
| Choose a Document Root on SharePoint | Attached files are kept in the library of this device; nothing to configure. |
| Keep a free area of cells beside each table | Use the notes of a view, comments on a record, or a custom field (Configuration). Free formulas are not offered. |

## What got better

- **Undo covers everything**, with redo, and the history is kept with the workspace: it is no longer limited to the last 10 changes of the session.
- **Named views exist on every screen**, personal or shared, with their filters, sort order and pinned columns.
- **Forms do not block the page.** A record opens in a side panel; you can keep reading the grid behind it.
- **Imports show what they will do** before writing, and are one history entry: they can be undone.
- **The command palette** (Ctrl+K) finds any command, project or record; **All commands** (Alt+M) is laid out like the former ribbon, tab by tab.
- **The language** of the interface is yours to choose: English, with the words of the workbook, or French.
- **Everything is configured in the application**: entities, fields, forms, views, options, labels. See [Configuration](help:configuration).
- **This help** is searchable, opens on the topic of the view you are in, and can be rewritten for your team.

## What is the same

The six views, the reference lists of Home → Data, the Getting Started guide, the right-click menus, typing and pasting in the grids, the Delete key, the WATS import, the archive of closed projects, Restore Deleted, the settings: same names, same order, same rules.

> Note: one person writes at a time. A second window on the same workspace opens read-only and says so.`,
  },
  'getting-started': {
    title: 'Getting started',
    body: `From an empty workspace to your first row in the Schedule.

## The Getting Started guide

The quickest way is the [Getting Started guide](cmd:guide.open): it leads you step by step and writes in the tracker as you go. It stays open beside the page and follows what you do elsewhere.

1. **Source**: start from a WATS report, or by hand.
2. **Projects**: one line per project. The Project Number is unique and stays taken even after a delete.
3. **Parts**: add them one by one, or **Paste a list...**: one part per line, the number then its description, separated by a tab, a semicolon or a comma. Parts already known are skipped and said so.
4. **PN Levels**: tick the parts of each project. With a single project, the PN Levels are created for it at once. **Set type** gives a Substantiation Type to several PN Levels.
5. **Suppliers** (optional): **Set suppliers...** gives the current and the future suppliers of several PN Levels in one gesture.
6. **Templates**: choose the Phase Template (eSync is proposed) and create the activities **for this project** or **for all projects**. Only what is missing is created.
7. **ECE estimate** (optional): load the estimated costs.
8. **Dates**: adjust lead times for a project, then **Set a start date**: the anchor activity (Gate A Completion is proposed) takes the date and the project is calculated from it.
9. **Ready**: a summary, and a button to the Schedule.

Each list of the guide has a search box and a **Show: New / All** switch (what you created in this session, or everything).

## By hand, in order

The objects depend on each other, so create them in this order:

1. a **project** (Create → Project);
2. a **part** and, if needed, a **supplier** (Home → Data);
3. a **PN Level**: the pair project × part, unique;
4. its **activities**: Schedule → Activity → Add Parts Activities, or a Phase Template;
5. open the **PN Level Schedule**: the row is there.

## The demonstration

Setup → Data Workbook → **Demo Workbook** loads a small set of projects, parts, PN Levels and activities to try things on. It is removed in one gesture.

## If it fails

- *The project does not show in the PN Level Schedule*: it has no PN Level yet.
- *A column is missing*: a column appears when at least one activity of that type exists.
- *Everything is greyed*: the workspace is read-only; the banner at the top says why.`,
  },
  'use-cases': {
    title: 'I want to…',
    body: `Each line leads to the page that explains the gesture.

## Set up the tracking of a project

- create the project, its parts and PN Levels → [Getting started](help:getting-started)
- load a WATS transition report → [Imports](help:imports)
- create the activities of the parts, apply a Phase Template → [Activities](help:activities)
- choose the columns I see → [The Schedule](help:schedule)

## Keep the calendar

- date, close, cancel or delete an activity → [The Schedule](help:schedule)
- recalculate the dates of a project → [Dates and calculation](help:schedule-dates)
- see what follows what → [Gantt Chart](help:gantt)
- know what to start with this week → [Agenda](help:agenda)
- know where the approvals stand → [Milestones](help:milestones)
- freeze the schedule and compare later → [Dates and calculation](help:schedule-dates)

## Work on the budget

- enter what was spent, close a month → [Budget](help:budget)
- change the forecast of an activity, adjust a total → [Budget](help:budget)
- take or revise the baseline → [Budget baseline](help:budget-baseline)
- read where we stand against the baseline → [Budget Variance](help:variance)
- keep purchase orders and project events → [Budget Variance](help:variance)

## Load and file

- import an ECE estimate → [Imports](help:imports)
- file a document, a supplier quote → [Documents and quotes](help:documents)
- archive a closed project, bring one back → [Settings and upkeep](help:settings-maintenance)

## Configure

- activity types, stages, Milestone and Phase Templates, value lists → [Reference data](help:reference-data)
- an entity, a field, a view, an option, a label → [Configuration](help:configuration)
- settings, colours, currencies → [Settings and upkeep](help:settings-maintenance)

## When something goes wrong

- a refusal I do not understand → [Q&A](help:troubleshooting)
- a rule that surprises me → [Rules that surprise](help:rules)
- I deleted something by mistake → Ctrl+Z, or **Restore Deleted** ([Settings and upkeep](help:settings-maintenance))`,
  },
};
