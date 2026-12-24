// The Tracker user guide, in English: the everyday views (Schedule, dates
// and calculation, activities, Agenda, Gantt Chart, Milestones, overview).
import type { HelpTexts } from './types';

export const EN_WORK: HelpTexts = {
  schedule: {
    title: 'The Schedule',
    body: `Two views, one grid. The **Project Schedule** has one row per project and carries the steps that have no part; the **PN Level Schedule** has one row per PN Level (a part changing supplier). On the left, the **fixed columns** you chose; on the right, **one column per activity type**, grouped under coloured **stages**. A column appears as soon as one activity of its type exists.

## Read a cell

A cell shows the **Forecasted Completion Date** of the activity, or a state: \`Completed\`, \`Cancelled\`, or \`Missing\` when a date was expected and is not there. An empty cell has no activity.

| Colour | Meaning |
| --- | --- |
| red | the date is in the past |
| yellow | it falls within fourteen days |

**Current Step** (a computed column) names the first open step of the row, as *stage - type*.

## Five ways to read the grid

**View** switches what the cells show and accept: **Dates**, **Next Deadline** (the nearest open task, else the end of the activity), **Comments**, **Lead Time**, **Forecasted Cost** (with a total per row). **Tasks** adds one column per task under each activity. The date commands are closed outside the Dates and Next Deadline views.

## Type in a cell

- a **date** dates the activity (\`2027-03-15\`; nothing before 2000);
- a **status** (\`Open\`, \`In Progress\`, \`Blocked\`, \`Completed\`, \`Cancelled\`) changes its state. A closing status sets *Completed On* to today and closes the open tasks;
- on an empty cell, either one **creates** the activity;
- anything else is refused and nothing is written.

A date typed on a closed activity reopens it. Cancelling asks for a **justification**.

## The Delete key

| The cell shows | Delete |
| --- | --- |
| a date | erases the date; the activity stays |
| a state | deletes the activity, after confirmation |
| a mixed selection | asks: activities and dates, dates only, or nothing |

A report follows when activities were deleted. Deleting hides: **Restore Deleted** brings an activity back with its tasks and its budget. An activity **required by a Milestone** cannot be deleted.

## Fixed columns, stages and views

- **Columns...** chooses and orders the fixed columns; the key columns stay. Right-click a header to **hide** a column or a whole **stage**.
- The fixed columns are typed in place like a form: closed lists accept their values whatever the case, dates and numbers are checked, a refusal names the cell. Computed and imported columns are read-only.
- Save what you see (columns, mode, hidden stages, filters) as a **named view**. *Standard* is the delivered one; *(modified)* says you changed something since.
- The header menu also offers **Add Activity...**, **Add Task...**, **Change Stage...** and **Change Color...** for the type of the column.

## Several rows at once

Paste a block: values only, one history entry, refusals listed together. **Mass Update...** writes one field on the selected cells (dates, status, lead time, comments replaced or appended with the date), creates the missing activities if you ask, and shows the count before writing.

See also: [Dates and calculation](help:schedule-dates), [Activities](help:activities).`,
  },
  'schedule-dates': {
    title: 'Dates and calculation',
    body: `## Start, end and lead time

An activity has a **Forecasted Completion Date** and a **Lead Time** in calendar days (its own, else the one of its type). Its **Start Date** follows: start = end − lead time. An activity from 1 January to 10 January has a lead time of 9.

In the form, type any two and the third follows; typing the start changes the lead time or the end, never the start alone. Three values that disagree, or a start after the end, are refused. A closed activity keeps its Start Date.

## Recalculate

Six commands under Schedule → Dates, also in the right-click menu:

| Command | It dates |
| --- | --- |
| **Update Line → From Selected Date...** | the whole project of the row, from the date of the cell |
| **Update Line → From First Date...** | the whole project, forward from its first date |
| **Update Line → From Last Date...** | the same dates, moved to end on its last date |
| **Update All → ...** | the same, for every project |

Each one shows a **preview** ("N forecast date(s) will be replaced…") and asks before writing. They write the Forecasted Completion Date and nothing else. They never run by themselves.

## How dates follow each other

- Forward, a step ends its lead time after the **latest** end of its predecessors. Example: A → B → (C 30 d, D 10 d); if B ends on day J, C ends at J+30 and D at J+10.
- Backward, each upstream step ends when the first step after it starts.
- A **missing** step (absent, cancelled, inactive type, completed without a date) is passed through. A **completed** step with a date stays where it is.
- A dated **project step** counts in every PN Level of the project; the project steps after the PN Levels follow the latest one.
- An activity **without predecessor** follows the first activity of the project.
- Rows that cannot be calculated (a loop, a missing lead time) are named in the preview and left as they are.

## Dependencies

**Dependencies...** shows what comes before and after an activity, where each link comes from (its own predecessors, its type, a project step, the column order), its float and whether it is on the critical path. It is read-only.

## The Schedule baseline

**Take Schedule Baseline...** freezes the dates and statuses of a project in a numbered version, with who approved it and why. A version is never changed; the list says **Intact** or **Altered** if its stored content no longer matches its fingerprint. **Compare Baselines...** sets two versions side by side: late activities, biggest slip, end date gap, activities added or removed.`,
  },
  activities: {
    title: 'Activities, tasks and PN Levels',
    body: `## Create activities

| Way | When |
| --- | --- |
| **Add Parts Activities** | the normal path: pick PN Levels, pick types, give common values, review line by line (*New*, *Exists: skipped*, *Refused*), create |
| a **Phase Template** | all at once for a project and its PN Levels; only what is missing is created, and a new PN Level receives the activities of the template of its project |
| **Create Here** | one activity, from an empty cell |
| **Add Project Activity** | a project step whose column does not exist yet |

The level comes from the type: a *Project* type lives on the project row, a *PN Level* type on the PN Level rows. One activity per type and per row.

## The activity form

Open it with a double-click or **Edit Activity**. It holds the status, the three dates, the comments, the next follow-up, and a **Budget** section: Estimated Cost (from an ECE import), Forecasted Cost, the gap between them, the currency, the Expense Category, the Budget Type and the **Spread** (Start, End, Even, Manual). **Spread...** shares the Forecasted Cost month by month, in amounts or in percentages; the total always equals the months plus what is unallocated.

**Close Activity** sets it Completed today and closes its open tasks. A cancelled activity asks for a justification, kept with its author and date.

## Tasks

The checklist of an activity: a title unique in the activity, a status, a forecast date, a completion date, a comment. One level only. The Next Deadline of the activity is its nearest open task, else its own end. A blocked task shows \`[BLOCKED]\` in the Agenda.

Tasks are listed under their activity in the **Activity Tree** tab, and as columns of the Schedule in Tasks mode.

## PN Levels and their suppliers

A PN Level is the pair project × part, unique even after a delete. Its form holds its status, its Substantiation Type, its team and its transition fields. **Suppliers...** lists its sourcing lines: role (*Current* or *Future*), supplier, quota from 0 to 100, unit cost, NRE, currency, and the quote the price comes from (*Valid*, *Expired*, *No expiry*).

**Delete PN Level** hides it with its activities, tasks and budget rows.

## The breakdown

**Activity Tree** shows project → PN Levels → activities → tasks as a tree you can type in; **WBS** draws the same as a diagram.`,
  },
  agenda: {
    title: 'Agenda',
    body: `The Agenda answers *what do I start with?* It lists the open activities and tasks that are dated, ranked by urgency: an **Overdue** block first, then one block per week.

## Reading the page

Each activity comes with its open tasks under it. **Due date** is the deadline, **Start by** is the deadline minus the lead time, **Next action** is the follow-up date when you postponed one. The **Flag** column tells what needs attention: *No task*, *Lead time missing*, *No date*, *Postponed*, *Postponed past due*. Red is past, yellow is within fourteen days.

Closed and cancelled items, items without date and those beyond the window are left out.

## Weeks shown

**Agenda Filters...** sets how many weeks you see: from 1 to 26, 4 by default. The Overdue block is always shown.

## Act from the Agenda

- type in the **Comments** cell: it is the comment of the activity or of the task;
- double-click a row to open its form;
- **Show in Schedule** opens the Schedule of the project of the row;
- **Postpone Follow-up...** sets the date you will look at it again. It moves no planning date: the deadline stays, the row simply ranks by its follow-up until then.

> Note: in the Excel add-in the Agenda had to be refreshed; here it follows the data.`,
  },
  gantt: {
    title: 'Gantt Chart',
    body: `The Gantt Chart answers *what follows what, and what is slipping?* It is read, not typed in.

## What is drawn

- a **bar** from end − lead time to end for each dated activity; a **diamond** when it has no lead time;
- summary rows for projects, parts and stages; task rows under their activity if you ask for them;
- **Milestone marks** on their dates, coloured by state;
- the **critical path**: the activities with no float;
- the **baseline** you chose, as a line under the bars, to see the slip;
- a line for today.

## Settings

**Gantt Settings...** chooses the scope (this project or all), the time scale (weekly to annual), which rows are shown (project, part, activity, task, stage, Milestones), whether closed activities and the critical path are shown. **Baseline...** picks the version drawn under the bars.

## Act on a row

Click or double-click a row to open its record; the right-click menu offers to edit, close or delete the activity, add a task, and the date commands.`,
  },
  milestones: {
    title: 'Milestones',
    body: `A Milestone is a Quality approval. It **informs, it blocks nothing**: its state is computed from the activities it requires, and nothing is refused because a Milestone is late.

## States

Each Milestone of the template of a project has required activity types and a **Closing Activity** that gives its date. Its state is one of *Done*, *Late*, *Due Soon* (within 28 days), *Open*, *Undated* or *No Closing Activity*. The columns say how many required activities are closed (x / y), which are missing, and which were cancelled without justification.

## Filters and detail

Filter by state with **Show** (all, late, due soon, missing, unjustified, done). **Milestone Detail...** lists the required activities of one Milestone with the state of each. **Add Missing Activities...** creates the required activities that do not exist yet, for the active types of the level.

## Templates

The **Milestone Template** of a project is chosen in its form; **Check Milestone Template...** says how many required activities a project misses. Templates are edited in [Reference data](help:reference-data). The delivered one, *Default (from catalogue)*, has seven Milestones from *Initiating* to *Post-Gate C - Project Closing*.`,
  },
  overview: {
    title: 'Overview and dashboards',
    body: `The **Overview** tab of a project gathers widgets: counts, what is late, the next deadlines, the budget at a glance. The **Dashboard** page does the same across projects, with your favourites and pinned projects.

Widgets are added, moved and removed in place; the layout is yours (it is kept with your profile). The star and the pin in the header of a project put it on your dashboard.`,
  },
};
