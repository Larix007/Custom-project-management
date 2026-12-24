// The vocabulary of the Tracker and small builders, shared by the oracles of
// the adjustments (Tst_BudgetAdjust, Tst_GroupAdjust, Tst_TotalAdjust).
import type { ScenarioNature } from '../../../src/domain/budget/options';
import type { AdjEntry, AdjustKind, AdjustRules } from '../../../src/domain/budget-adjust/model';
import { sayInEnglish } from '../../../src/domain/budget-adjust/messages';
import type { TextKit } from '../../../src/domain/budget-adjust/texts';
import type { AdjRecord } from '../../../src/domain/budget-adjust/total';
import type { MonthKey } from '../../../src/domain/util/dates';
import { formatCents, type Cents } from '../../../src/domain/util/money';
import { fillTemplate } from '../../../src/domain/util/text';
import { adjustLabels } from '../../../src/packs/tracker/features/budget-adjust';

export const RULES: AdjustRules = {
  types: ['MANAGED', 'CAPITAL'], unknown: 'UNKNOWN', adjustment: 'ADJUSTMENT',
  scopes: { all: 'ALL', group: 'GROUP', total: 'TOTAL' }, journal: { group: '#ADJUSTMENT', total: '#TOTAL-ADJUSTMENT' },
  categories: ['SUBSTANTIATION', 'TOOLING', 'QUALITY', 'TESTING', 'RAW_MATERIALS', 'OTHER', 'ADJUSTMENT'],
};

export const M = (year: number, month: number): MonthKey => `${year}-${String(month).padStart(2, '0')}` as MonthKey;
/** Amounts are written as the VBA tests write them (units); the rules count cents. */
export const c = (units: number): Cents => Math.round(units * 100);
export const usd = (cents: Cents): string => `${formatCents(cents, { group: ',' })} USD`;

export const entry = (nature: ScenarioNature, type: string, category: string, line: string, month: MonthKey | null, units: number, adjustment?: AdjustKind, item = ''): AdjEntry =>
  ({ nature, type, category, line, item, month, amount: c(units), adjustment });
/** A computed entry of a work item (Tst_BudgetAdjust.Act). */
export const act = (item: string, type: string, category: string, month: MonthKey | null, units: number): AdjEntry => entry('computed', type, category, `PN${item}`, month, units, undefined, item);
export const rec = (id: string, type: string, month: MonthKey, units: number, target: number | null, scope: string): AdjRecord =>
  ({ id, type, month, amount: c(units), target: target === null ? null : c(target), scope, reason: 'why', updatedBy: 'Jane Doe', updatedOn: '2026-11-20' });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const VOCABULARY = { typeLabel: 'Budget Type', lineLabel: 'PN Level', computed: 'FORECAST', actual: 'ACTUAL', unknown: 'UNKNOWN', noLine: 'Unknown PN Level', allLines: 'All PN Levels', types: 'MANAGED, CAPITAL', typesOrUnknown: 'MANAGED, CAPITAL or UNKNOWN' };
const english = sayInEnglish(VOCABULARY);

/** The texts as the Tracker pack words them (its labels over the English of the engine). */
export const KIT: TextKit = {
  say: (code, params = {}) => {
    const label = (adjustLabels as Record<string, string>)[`adjust.${code}`];
    return label === undefined ? english(code, params) : fillTemplate(label, { ...VOCABULARY, ...params });
  },
  money: usd,
  month: (month) => (month ? `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}` : ''),
  lineLabel: (line) => (line === '' ? 'Project level' : line === '#TOTAL' ? 'Unknown PN Level' : `P/N ${line}`),
  scenario: (nature) => (nature === 'actual' ? 'ACTUAL' : nature === 'computed' ? 'FORECAST' : 'BASELINE'),
  value: (value) => value.toUpperCase(),
};
