// The Tracker user guide, in English: imports, documents, reference data,
// settings and upkeep.
import type { HelpTexts } from './types';

export const EN_SETUP: HelpTexts = {
  imports: {
    title: 'Imports',
    body: `Two imports load data from Excel files. Both show what they will do before writing, end with a report, and are one entry of the history.

## From WATS

The transition report creates and fills projects, parts, suppliers and PN Levels. Eight columns are required; sixteen optional ones are taken when present. Four independent options:

| Option | Effect |
| --- | --- |
| **Create the new records** | new projects, parts, suppliers, PN Levels |
| **Fill the blanks** | never overwrites what you typed |
| **Replace the different values** | the file wins |
| **Clear what the file leaves blank** | only the fields that can be cleared |

The supplier of an existing PN Level is never written. A value outside a closed list is refused and named, never replaced. *TQE Name* assigns the TQE role, *Volume (Yearly)* the annual demand of the part, and the Gate A and IPT dates feed the corresponding project steps.

## ECE Estimate

The ECE import loads the estimated costs of a project from the ECE file itself, in five steps you can go back through:

1. **Source**: the file and its project; a second file of the same project **updates** a folder already imported or adds a new one.
2. **Activity mapping**: each cost column goes to an activity type. **New Activity Type...** opens the form of the catalogue filled in from the column, **Edit type...** the one of the type chosen.
3. **Part mapping**: the rows the file names differently from your parts.
4. **Project steps**: where the costs without a part go.
5. **Import**: what will be added, filled, replaced or cleared, then the report.

The **Estimated Cost** of the activities is recalculated; the **Forecasted Cost** follows the estimate as long as you have not changed it. In the Getting Started guide, **Edit ECE...** opens a file already imported without the Excel file.

## Your own imports

[Open the import](cmd:imports.open) to load a CSV, Excel or JSON file, or a table you paste, with a profile: the columns are matched to fields, and the preview says what each row will do. **Import profiles…** creates, duplicates and edits the profiles.

## The report

Each import ends with its journal: what was created, changed and left, then one line per value refused, with its row and the reason. **Copy** and **Export the report…** keep it. A row refused does not stop the others; the whole import is one entry of the history, undone in one gesture.`,
  },
  documents: {
    title: 'Documents and quotes',
    body: `## External references

The **Documents** tab lists the documents of a project and of its PN Levels: a type (ERF, Form 5012, NNPO… 28 are delivered), a number, a status (*Draft*, *Submitted*, *Approved*, *Rejected*, *Cancelled*), an approval date, an owner, and at most one file. A type belongs to the project or to the PN Level.

## Attach a file

Attach, replace, detach or open the file of a document from its row. Files are kept in the library of this device; the **Doc** column says whether a file is attached and found. Some extensions (programs, scripts) are never accepted.

> Note: there is no Document Root to choose any more. **Document Root...** opens the library: the files kept and their limits.

## Supplier quotes

The **Quotes** tab lists the quotes of a PN Level: supplier, number, dates, unit price, NRE, currency. A quote is *Valid*, *Expired* or has *No expiry*. A sourcing line can designate the quote its price comes from; deleting a designated quote is refused.

## Document types

Setup → Documents → **Document Types...** edits the catalogue; **Restore Default Document Types** brings the delivered ones back without touching yours.`,
  },
  'reference-data': {
    title: 'Reference data',
    body: `Everything the views are built from is a list you can edit: Home → Data, or the **Referentials** and **Templates** pages.

## The lists

Each list has a search box, a multiple selection and **Add / Edit / Delete**. Suppliers, employees and roles are never deleted: **Deactivate** them. An inactive element is no longer offered but stays on the records that carry it. A part cannot be deleted while a PN Level uses it.

## Activity Types

The catalogue of steps: 76 are delivered in five stages. A type has a name (unique), a **code** made from the name (*Pilot Run* gives \`PILOT_RUN\`; a code already taken gets \`_2\`) that never changes afterwards, a stage, a **level** (Project or PN Level), a default lead time and status, its **predecessors** (no loop), and budget defaults. Order them with the arrows; deactivate rather than delete.

**Change of level** asks what to do with the existing activities: *Convert* (merge the PN Level activities into one project step, or share a project step between the PN Levels, to the cent), *Delete*, *Leave*.

## Stages

Five delivered: Sourcing Strategy, Project Launch, Development, Substantiation, Project Take over. A stage has a colour, a rank and *On Transitions* (shown on the PN Level Schedule). Its id is never reused.

## Milestone Templates

A template is a list of Milestones: a level, required activity types and a Closing Activity each. **Assign To Projects** gives a template to several projects.

## Phase Templates

A Phase Template is a list of activities to create: type, Substantiation Types it applies to (empty = all), lead time, predecessors, tasks. The delivered **eSync** template has common project activities and three variants (CR, CRAM / MD-CRAM, QS). Assigning a template to a project does not create anything by itself; **Apply To Project** does, and creates only what is missing.

## Value lists, roles, currencies

- **Value Lists...**: Project Types, Substantiation Types. A value in use is deactivated, never removed.
- **Roles...** and **Role Assignments...**: who holds which role on a project or a PN Level.
- **Currencies...**: one rate per currency towards the default one, no history. USD and CAD are delivered.

Entities, fields, forms, views and labels themselves are changed in [Configuration](help:configuration).`,
  },
  configuration: {
    title: 'Configuration',
    body: `Everything the tracker is made of can be changed in the application, on the **Configuration** page (menu of your profile). Each change is one entry of the history and is undone like any other. An update of the application never overwrites what your team changed.

## The tabs

| Tab | You change |
| --- | --- |
| **Value lists** | the values offered, their colour, their role, and what each value may become |
| **Entities** | what the workspace keeps: add an entity of your own, rename one |
| **Custom fields** | the fields added to an entity |
| **Forms** | the order and the groups of the fields of a form |
| **Views and tabs** | the tabs of a project and the views of the workspace |
| **Names** | any word of the interface |
| **Options** | the options of each feature: thresholds, choices, lists |
| **Configuration file** | all of it, written to a file or taken from one |

## Add an entity

Give its name, its plural, the name of its title field and, if needed, what it **hangs under**. The entity gets its table; under the projects it also gets its tab, on the same grid as every other list. Add its fields in **Custom fields**: they are then in its form, its grid, its imports. An entity that another one names cannot be removed; one that holds records asks first, and Undo brings it back with them.

## Add or arrange a view

Choose where it goes, its kind (a grid, a Gantt Chart, an agenda…) and what it shows. Views are renamed in the table, moved, removed; a delivered view you removed or changed comes back as delivered in one click.

## What a status may become

In a value list, **May become** says which values may follow each one. The rule holds wherever the value is written: form, grid, paste, import. Nothing ticked means any value.

## The options

Each option has its name, its help and its bounds; a value outside them is refused with the reason. The wiring of the pack is hidden unless you ask for it.

## Grids in the settings

The tables of these pages are the grid of the other views: sort, filter, copy, paste a block, arrange the columns.

## Your own choices

**Preferences** holds what is yours: language, theme, formats, shortcuts, order of the tabs. The language also changes the names of the tracker (views, fields, commands); the names your team gave are never translated. A profile can be duplicated, exported to a file and imported on another device.`,
  },
  'settings-maintenance': {
    title: 'Settings and upkeep',
    body: `## Settings

Setup → Settings → **Settings...** holds the settings of the tracker (alert thresholds, default currency, weeks of the Agenda…); **Schedule Colors...** the header colour of each family of fixed columns. Your own choices (language, theme, date format, shortcuts) are in **Preferences**.

## Saving and copies

Every change is saved as you make it. **Ctrl+S** writes a copy of the whole workspace to a file; a daily restore point is kept automatically. Open the history (top bar) to undo, redo or go back to an earlier state.

## Deleted elements

**Restore Deleted...** lists what was deleted, by batch: restoring a project brings back its PN Levels, activities and tasks deleted with it. A restore is refused when the number was taken again.

## Archive

**Archive Projects...** writes closed projects to an archive file and removes them from the workspace; **Import Archive...** brings one back with its identifiers. The file is checked before anything is erased.

## Upkeep

- [Verify Installation](cmd:maintenance.verify) checks tables, keys and references, and offers to repair.
- **Rebuild Workbook** replays the delivered updates and recomputes what is derived.
- **Open Log** shows the activity log; **About** the version.
- **Reset Workbook Data...** empties the working tables after a restore point.

## Updates of the delivered data

When a newer version delivers new default data (types, templates, lists), it adds what is missing once and never changes what your team edited.

## Read-only

A second window on the same workspace, or a workspace written by a newer version, opens read-only: a banner says why, and every command that writes is greyed with the reason.`,
  },
};
