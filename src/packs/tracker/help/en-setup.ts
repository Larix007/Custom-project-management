// The Tracker user guide, in English: imports, documents, reference data,
// settings and upkeep.
import type { HelpTexts } from './types';

export const EN_SETUP: HelpTexts = {
  imports: {
    title: 'Imports',
    body: `Two imports load data from Excel files. Both show what they will do before writing, write everything or nothing, end with a report you can copy, and are one entry of the history.

## From WATS

The transition report creates and fills projects, parts, suppliers and PN Levels. Eight columns are required; sixteen optional ones are taken when present. Four independent options:

| Option | Effect |
| --- | --- |
| **Create the records missing from the workbook** | new projects, parts, suppliers, PN Levels |
| **Fill the blank fields with the file values** | never overwrites what you typed |
| **Replace existing values with the file values** | the file wins |
| **Clear the fields the file leaves blank** | only the fields that can be cleared |

The supplier of an existing PN Level is never written. A value outside a closed list is refused and named, never replaced. *TQE Name* assigns the TQE role, *Volume (Yearly)* the annual demand of the part, and the Gate A and IPT dates feed the corresponding project steps.

## ECE Estimate

The ECE import loads estimated costs: each cost column is mapped to an activity type, each row to a part, and the **Estimated Cost** of the activities is recalculated. The **Forecasted Cost** follows the estimate as long as you have not changed it.

> Note: in this version the ECE import reads a flat file of estimate lines (profile *From ECE*). The five-step wizard that reads the ECE sheet layout directly is not available yet.

## Your own imports

[Open the import](cmd:imports.open) to load a CSV or Excel file with a profile: the columns are matched to fields, the matching is remembered, and profiles are edited in the application.`,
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

Fields, forms, lists and labels themselves are changed in **Configuration**.`,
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
