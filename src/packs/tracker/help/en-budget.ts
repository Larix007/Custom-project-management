// The Tracker user guide, in English: the budget (matrix, baseline, variance).
import type { HelpTexts } from './types';

export const EN_BUDGET: HelpTexts = {
  budget: {
    title: 'Budget',
    body: `The Budget answers *what does it cost?* It is a matrix of months for one project, in a single currency: the **Budget Currency** of the project.

## Three types of entry

| Type | What it is | Who feeds it |
| --- | --- | --- |
| **BASELINE** | the approved envelope, versioned | a revision you apply |
| **FORECAST** | what the activities are expected to cost | computed from the activities, never stored by hand |
| **ACTUAL** | what was really spent | you, month by month |

## Read the matrix

Rows are hierarchical: project → **PN Level** → **Budget Type** → **Expense Category** → **activity**; each row adds up what is below it. Project level comes first, then the PN Levels in the order of the Schedule, then the **ADJUSTMENT** lines. **Level** folds the table to the depth you want.

Columns are months, then yearly totals for the months further away. **Before**, **After** and **Not dated** appear when they hold an amount, so that nothing leaves the **Total**. A blank cell means no entry; zero is an amount.

**Budget Filters...** sets the view (one type or the three together), the Budget Type, the period, the baseline version, the level, the display currency, the activity types and statuses, and two options: *Show the project total* and *Show totals by Budget Type and Expense Category*.

## Where the forecast comes from

Each activity that is not cancelled gives its **Forecasted Cost**, shared over months by its **Spread**: *Start* (all in the first month), *End*, *Even* (weighted by the days of each month: 1,000.00 from 15 January to 8 April gives 194.80, 355.23, 355.23 and 94.74), or *Manual*. An activity without date goes to *Not dated*. An activity in another currency is converted at the rate of the tracker; without a rate it is **not counted** and named above the table.

- **Type a month of an activity's forecast**: the activity becomes *Manual*, in amounts, and its Forecasted Cost follows the months.
- **Forecast of the Cell** lists the activities behind a cell.
- **Type the FORECAST total of a month**: the difference is kept as an **ADJUSTMENT** with a reason. If the computed total moves later, the adjustment is flagged *off target*.
- **Adjust a subtotal** or a total of the project the same way: the difference goes to an Adjustment row (under *Unknown PN Level* for a project total).

## Enter the actuals

Type in a cell of an **ACTUAL** row, or use **Add Entry** for a line that does not exist yet (PN Level, Budget Type, Expense Category, month, amount, purchase order). Amounts are kept to the cent. One level only per month, Budget Type and entry type: an amount entered on a whole category cannot coexist with amounts on its activities.

Pasting a block is one gesture, all or nothing on the ACTUAL rows. **Delete Line** removes the entries of a row.

## Open and closed months

At most two months are open for the actuals. **Close Month...** closes the oldest, **Reopen Month...** the last closed one; from the 20th, the application offers to close the previous month. Typing in a closed month is a **correction**: it asks for a reason and is written to the corrections journal (old amount, new amount, who, when). Future months refuse actuals.

## Another currency

Choose a display **Currency** in the filters to read the Budget converted. A converted Budget is read-only.`,
  },
  'budget-baseline': {
    title: 'Budget baseline',
    body: `The baseline is the **approved** envelope. An approved version is never modified: you revise it, which creates the next one.

## The revision cycle

1. **Start Revision** opens a draft: a snapshot of the forecast (its adjustments and its *Not dated* amounts included), or a blank one.
2. In the draft, the months of the baseline rows can be typed; **Update Draft from Forecast** takes the snapshot again.
3. **Apply Revision** asks who approved it and why: the draft becomes the **CURRENT** version, the former one becomes **SUPERSEDED**.
4. **Discard Revision** drops the draft and changes nothing.

Only one draft at a time. The rates used by a version are frozen with it.

## Past versions

Choose a **Baseline Version** in Budget Filters to look at a past version. **Compare Versions** sets two versions side by side, row by row, with the difference.

## What the baseline does not do

It does not follow the forecast by itself, and it does not block anything: it is the reference the [Budget Variance](help:variance) measures against.`,
  },
  variance: {
    title: 'Budget Variance',
    body: `The Budget Variance answers *where are we against what was approved?* It is a report for one project, read-only, always up to date.

## The table

| Column | Meaning |
| --- | --- |
| **BAC** | budget at completion: the baseline |
| **EAC** | estimate at completion: the forecast (plus the actuals of cancelled activities) |
| **AC** | actual cost to date |
| **VAC** | BAC − EAC |
| **ETC** | EAC − AC |

## The sections

- **Cost indicators**: the same measures for the whole project, with notes when something cannot be computed.
- **Commitments and budget changes**: open commitments, available, left to commit, original budget, approved changes and the number of revisions.
- **Earned value** at the **Status Month**: progress is estimated from time elapsed in each activity, then PV, EV, AC, CV, SV, CPI, SPI and TCPI. Unfavourable indices are highlighted.
- **Committed vs invoiced**: one line per purchase order, with a status derived from what was invoiced.
- **Monthly variance**: forecast against actual, month by month. A month is flagged when its gap is over the **alert amount** (30,000 by default) *or* over the **alert % of forecast** (10 %); a gap exactly at a threshold is not flagged, and a threshold left blank or at 0 is off. Only a past month, or the current month once it has an actual, is judged.

**Variance Filters...** chooses the baseline version, the Status Month and whether the project total is shown. **Comment Variance...** keeps a comment on a month as a project event.

## Purchase orders and events

**Purchase Orders** (Home → Data) hold a supplier, a status, a currency and one line per PN Level; *Committed* is the sum of the lines, *Invoiced* the actuals that cite the order. **Check Orders** lists what does not match. Entering an actual under an open order asks for confirmation.

**Project Events...** is a dated journal: date, budget month, PN Level, category, description.`,
  },
};
