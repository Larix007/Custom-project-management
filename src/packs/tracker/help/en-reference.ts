// The Tracker user guide, in English: rules that surprise, Q&A, glossary,
// keyboard.
import type { HelpTexts } from './types';

export const EN_REFERENCE: HelpTexts = {
  rules: {
    title: 'Rules that surprise',
    body: `## Project steps and part steps

The **level** belongs to the activity type. A *Project* type is a step of the project row; a *PN Level* type is a step of each part. An activity is never both, and its level is imposed when it is created.

## The Next Deadline Date is computed, not typed

It is the nearest open task of the activity, else the end of the activity; a date in the past still counts; without any date it reads \`Missing\`.

## The Start Date follows the end

Start = Forecasted Completion Date − lead time. You never set it alone: typing a start changes the lead time or the end. An end typed alone on an activity that had a start changes its lead time.

## Closing an activity closes its tasks

A closing status (*Completed*, *Cancelled*) sets *Completed On* and closes the tasks still open. A forecast date typed afterwards reopens the activity.

## A deleted element is hidden, not erased

It leaves every view with what depends on it; its number or its key stays taken; **Restore Deleted** brings the batch back. What is really erased: an archived project (it is in its archive file), and a topic or view you remove yourself.

## A value outside a list is refused, never replaced

Typed, pasted or imported, a value that a closed list does not hold is refused and named. Case, spaces and dashes are forgiven (\`md cram\` reads *MD-CRAM*).

## A Milestone informs, it blocks nothing

Its state is computed; no entry is refused because a Milestone is late. The Milestone Template of a project is the one it had when created, until you change it.

## The forecast is computed, the adjustments are differences

The FORECAST is never stored by hand: it is recomputed from the activities. A total you type is kept as the **difference** to the computed total, with its reason; when the computed total moves, the adjustment is *off target* and says so.

## Totals are never typed directly

A total row adds up what is below. Typing a new total creates an adjustment, never changes the rows under it. An actualised month locks nothing: the forecast of that month stays computed.

## One level per month

For one Budget Type, one entry type and one month, amounts live at a single level (project, category, PN Level or activity). This is what keeps totals from counting twice.

## One writer at a time

The first window writes; the others read. Authors and dates are kept on deletions, cancellations, adjustments, corrections and baselines.`,
  },
  troubleshooting: {
    title: 'Q&A',
    body: `## The Schedule

**My project is not in the PN Level Schedule.** It has no PN Level. Create a part, then the PN Level.

**A column I expect is missing.** No activity of that type exists yet, its stage is hidden, or the type is inactive. Check the view: *(modified)* tells that something differs from the saved one.

**The cell refuses what I type.** It accepts a date (year, month, day; nothing before 2000) or a status. In the Comments, Lead Time or Forecasted Cost view it accepts a text, a whole number of days or an amount.

**I cannot delete this activity.** A Milestone requires it. Cancel it with a justification instead.

**Creating the activity is refused: it was deleted.** Its type stays taken on that row. Restore it with **Restore Deleted**.

**Update Line changed nothing on a row.** The preview named it: a loop between predecessors, or a lead time missing.

## The Budget

**The cell cannot be typed in.** FORECAST rows are computed; BASELINE rows are typed only in an open revision; a converted Budget (another display currency) is read-only; total rows take a total only where an adjustment is possible. The refusal says which.

**My actual is refused.** The month is still to come, or an amount already exists at another level for that month and Budget Type, or the amount is not a number to the cent.

**The month is closed.** Type anyway: it is a correction and asks for a reason. Or **Reopen Month...** if it is the last closed one.

**An activity is "not counted".** Its currency has no rate. Give one in **Currencies...**.

**ADJUSTMENT OFF TARGET.** The computed total moved since the adjustment was typed. Open the adjustment: keep the difference, or type the total again.

## Imports

**A row of the WATS file is refused.** The report names the row and the value: a Project Type or a Decision outside its list, or a required column left blank.

## General

**Everything is greyed.** The workspace is read-only: another window holds it, or it was written by a newer version. The banner says which.

**I made a mistake.** Ctrl+Z. The history (top bar) lists every gesture and takes you back to any of them.

**I cannot find a command.** Ctrl+K and type its name, or Alt+M for the full menu.`,
  },
  glossary: {
    title: 'Glossary',
    body: `| Word | Meaning |
| --- | --- |
| **Activity** | one step of the transfer: a column of a Schedule, at most one per type and per row. Its key is project, part and type. |
| **Activity Type** | an entry of the catalogue of steps; it carries the stage, the level, the default lead time and the predecessors. |
| **ACTUAL** | the entry type of what was really spent. |
| **Adjustment** | the difference that brings a total to the amount you typed, with its reason. |
| **Baseline (budget)** | the approved envelope, versioned: draft, CURRENT, SUPERSEDED. |
| **Baseline (schedule)** | a numbered, immutable snapshot of the dates and statuses of a project. |
| **Budget Type** | MANAGED or CAPITAL; UNKNOWN for adjustments of a whole project. |
| **Closing status** | *Completed* or *Cancelled*. |
| **Critical path** | the activities whose float is zero or less. |
| **Current Step** | the first open step of a row, shown as *stage - type*. |
| **Expense Category** | Substantiation, Quality, Travel Expenses, Tooling, Raw Materials, Engineering, Other; ADJUSTMENT is reserved. |
| **Float** | how many days an activity can slip without moving the end of its PN Level. |
| **FORECAST** | the entry type computed from the Forecasted Cost of the activities. |
| **Lead time** | the duration of an activity in calendar days. |
| **Milestone** | a Quality approval, computed from the activities it requires. |
| **Missing** | a date that was expected and is not there. |
| **Phase Template** | a list of activities to create for a project and its PN Levels. |
| **PN Level** | a part changing supplier in a project: one row of the PN Level Schedule. Formerly "transition". |
| **Project row** | the row of a project in the Project Schedule: it carries the steps without part. |
| **Revision** | the way to change a budget baseline: a draft, applied as the next version. |
| **Sourcing line** | a supplier of a PN Level in a role, *Current* or *Future*. |
| **Spread** | how a Forecasted Cost is shared over months: Start, End, Even, Manual. |
| **Stage** | a coloured group of activity types; the columns are ordered by stage. |
| **Substantiation Type** | how a part is substantiated (CR, CRAM, MD-CRAM, QS…); it selects the variant of a Phase Template. |
| **Task** | a checklist item under an activity. |
| **Workspace** | what the Excel add-in called the data workbook: all the data of the team, kept by this application. |`,
  },
  shortcuts: {
    title: 'Keyboard and help',
    body: `| Key | Does |
| --- | --- |
| **F1** | opens this help on the topic of the view you are in |
| **Ctrl+K** | search or run any command |
| **Alt+M** | all commands, tab by tab |
| **Ctrl+Z** / **Ctrl+Y** | undo, redo |
| **Ctrl+Shift+H** | the history |
| **Ctrl+S** | save a copy of the workspace |
| **Alt+N** | new project |
| **F2**, **Enter** | edit the cell |
| **Delete** | clear the cells, or delete what they stand for |
| **Shift+F10** | the right-click menu |
| **Escape** | close the panel in front |

The full list, with the shortcuts you changed, is in [Keyboard shortcuts](cmd:maintenance.keys).

## About this help

Search with the box at the top: every word must be found, accents and case aside. The **?** beside the tabs of a project opens the topic of the view shown.

A topic can be rewritten for your team (the pencil), in the language shown, and a topic of your own added (the plus). **Restore the delivered text** comes back to the original. These changes are part of the workspace and of its history.`,
  },
};
