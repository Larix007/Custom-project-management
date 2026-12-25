// The notice and the summary of filters of a pivot view, worded (Tracker
// Bmx_Text.NoticeText, FilterLines, ConvertedNoticeText; R-BUD-74, R-BUD-75):
// which sentences are said is a rule of the domain; their words are texts of
// the engine a pack overrides (the Tracker keeps its exact sentences).
import { typesCaption } from '../../domain/budget/pivot-items';
import { filterPart, filterText, joinNotice, noticeGroups, type NoticePart } from '../../domain/budget/pivot-text';
import { clean } from '../../domain/util/text';
import { lineLabel } from '../../domain/work/model';
import { monthText, type BudgetServices } from './context';
import { extensionNotices, totalTypedIn } from './extensions';
import { natureOf } from './ledger';
import type { PivotModel } from './pivot-model';

const MAX_NAMED = 3;

/** The items left out for want of a rate, as the notice names them (R-BUD-38): three at most, then "and N more". */
function noRateText(services: BudgetServices, names: readonly string[]): string {
  if (names.length === 0) return '';
  const { i18n } = services;
  return i18n.t('budget.noRate.notice', { names: names.slice(0, MAX_NAMED).join('; '), others: names.length > MAX_NAMED ? i18n.t('budget.noRate.others', { count: names.length - MAX_NAMED }) : '' });
}

const natures = (model: PivotModel): { computed: boolean; snapshot: boolean; typed: boolean } => {
  const all = new Set(model.layout.scenarios.map((scenario) => natureOf(model.ctx, scenario)));
  return { computed: all.has('computed'), snapshot: all.has('snapshot'), typed: all.has('actual') || all.has('plain') };
};

/** R-BUD-75: the notice above the grid. `shows` says which natures of scenario the layout holds. */
export function pivotNotice(services: BudgetServices, model: PivotModel, shows: { computed: boolean; snapshot: boolean; typed: boolean } = natures(model)): string {
  const { i18n } = services;
  const display = model.display;
  const groups = noticeGroups({
    hasProject: model.projectId !== '', currency: model.currency, shows, multi: model.layout.scenarios.length > 1, version: model.version.shown,
    converted: display?.converted ? { from: display.project, to: display.shown, factor: display.factorText } : undefined,
    itemFiltered: model.kept !== null, status: model.state.status, noRate: noRateText(services, model.noRate), totalHidden: !model.state.total, totalTyped: totalTypedIn(services, model, shows),
  });
  const say = (part: NoticePart): string => (part.key === 'budget.pivot.notice.text' ? String(part.params?.text ?? '') : i18n.t(part.key, part.params));
  const missing = model.version.missing !== '' ? i18n.t('budget.pivot.notice.versionMissing', { version: model.version.missing }) : '';
  // What another feature has to say of the view (an adjustment off its total typed) comes last.
  return [missing, joinNotice(groups, say), ...extensionNotices(services, model, shows)].filter((text) => text !== '').join(' ');
}

/** R-BUD-75: the two lines that say what the view shows: where and what, then how. */
export function filterLines(services: BudgetServices, model: PivotModel): [string, string] {
  const { i18n } = services;
  const { ctx, state } = model;
  const t = (key: string, params?: Record<string, unknown>): string => i18n.t(`budget.pivot.summary.${key}`, params);
  const none = t('none');
  const root = ctx.work?.levels[0];
  const rec = root ? ctx.reader.table(root.entity).get(model.projectId) : undefined;
  const named = rec ? (model.options.projectName ?? []).map((field) => clean(rec[field])).filter((part) => part !== '') : [];
  const project = named.length > 0 ? named.join(' - ') : root && ctx.work ? lineLabel(ctx.work, { level: root, id: model.projectId }) : model.projectId;
  const display = model.display;
  const currency = display?.converted ? t('converted', { currency: display.shown }) : model.currency;
  const hasVersions = ctx.options.scenarios.roles.snapshot !== undefined && ctx.options.ledger.fields.version !== undefined;
  const typeNames = state.types.map((code) => model.types.find((type) => type.code.toUpperCase() === code.toUpperCase())?.label ?? code);
  const activity = model.options.itemFilter === false || ctx.work === undefined ? [] : [
    ...(model.types.length > 0 ? [filterPart(t('types'), typesCaption(typeNames, model.types.length, { all: t('allTypes'), of: t('typesOf') }), none)] : []),
    filterPart(t('status'), i18n.t(`budget.pivot.status.${state.status}`), none),
    ...(model.kept !== null ? [t('unlinkedHidden')] : []),
  ];
  // R-BUD-75 (Bud_Period.FilterPartText): the month in force, on a view that shows the rows a closed month locks.
  const closed = model.closedThrough ? i18n.t('budget.closedThrough', { month: monthText(services, model.closedThrough) }) : '';
  const first = filterText([
    filterPart(t('project'), project, none),
    // The view by its name: the key the pack gave it (the Tracker prints "FORECAST + ACTUAL"), else the name of its scenario.
    filterPart(t('view'), model.options.layouts?.length ? model.layout.key : model.layout.label ?? model.layout.key, none),
    hasVersions ? filterPart(t('version'), model.version.shown === '' ? t('versionActive') : t('versionNumber', { version: model.version.shown }), none) : '',
    filterPart(t('currency'), currency, none),
    ...activity, closed,
  ]);
  const filters = (model.options.filters ?? ctx.options.ledger.dimensions.filter((dimension) => dimension.kind === 'value').map((dimension) => dimension.key)).map((key) => {
    const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === key);
    const kept = state.filter[key] ?? [];
    return dimension ? filterPart(dimension.label, kept.length === 0 ? t('all') : kept.join(', '), none) : '';
  });
  const groupNames = (model.options.groupTotals ?? []).map((key) => ctx.options.ledger.dimensions.find((dimension) => dimension.key === key)?.label ?? key);
  const depth = state.depth >= 1 && state.depth < model.levels.length ? state.depth : model.levels.length;
  const second = filterText([
    filterPart(t('period'), t('periodValue', { from: monthText(services, model.period.from), to: monthText(services, model.period.to) }), none),
    ...filters,
    filterPart(t('level'), model.levels[depth - 1]?.label ?? '', none),
    filterPart(t('detailed'), String(model.detailed), none),
    filterPart(t('past'), t(state.pastByYear ? 'pastByYear' : 'pastByMonth'), none),
    filterPart(t('total'), t(state.total ? 'shown' : 'hidden'), none),
    state.groups && groupNames.length > 0 ? filterPart(t('groups', { names: groupNames.join(t('and')) }), t('shown'), none) : '',
  ]);
  return [first, second];
}
