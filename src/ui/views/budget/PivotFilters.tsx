// The filters of a pivot view (F-BUD-04..10, R-BUD-72, C-BUD-01..13): the
// period, the level, the months detailed, the past by month or by year, the
// totals, the values kept of each dimension, the work items kept by type and
// by status, the version on display and the display currency. Nothing is
// applied until every field reads: a refusal names its field and the window
// stays open (R-BUD-72).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { chooseDisplayCurrency, offeredCurrencies } from '../../../application/budget/currencies';
import type { PivotModel } from '../../../application/budget/pivot-model';
import { chosenTypes } from '../../../domain/budget/pivot-items';
import { STATUS_CLASSES, tryDetailedMonths, tryVersion, type PivotState, type StatusClass } from '../../../domain/budget/pivot-state';
import { isMonthKey, type MonthKey } from '../../../domain/util/dates';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useApp } from '../../shell/app-context';
import { servicesOf } from './state';

export function PivotFilters({ model, onApply, onClose }: { model: PivotModel; onApply(state: PivotState): void; onClose(): void }): JSX.Element {
  const app = useApp();
  const { t } = app;
  const { ctx, state, options } = model;
  const [from, setFrom] = useState<string>(state.from ?? '');
  const [to, setTo] = useState<string>(state.to ?? '');
  const [detailed, setDetailed] = useState(state.detailed > 0 ? String(state.detailed) : '');
  const [depth, setDepth] = useState(state.depth >= 1 && state.depth < model.levels.length ? state.depth : model.levels.length);
  const [pastByYear, setPastByYear] = useState(state.pastByYear);
  const [total, setTotal] = useState(state.total);
  const [groups, setGroups] = useState(state.groups);
  const [filter, setFilter] = useState<Record<string, string[]>>(state.filter);
  const [types, setTypes] = useState<string[]>(state.types);
  const [status, setStatus] = useState<StatusClass>(state.status);
  const [version, setVersion] = useState(state.versions[model.projectId] ?? '');
  const [currency, setCurrency] = useState(model.display?.shown ?? model.currency);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState<{ field: string; text: string } | null>(null);
  const text = (event: Event): string => (event.target as HTMLInputElement).value;
  const filterKeys = options.filters ?? ctx.options.ledger.dimensions.filter((dimension) => dimension.kind === 'value').map((dimension) => dimension.key);
  const hasVersions = ctx.options.scenarios.roles.snapshot !== undefined && ctx.options.ledger.fields.version !== undefined;
  const currencies = ctx.options.currencies?.displaySetting ? offeredCurrencies(ctx, currency) : [];
  const itemFilter = options.itemFilter !== false && ctx.work !== undefined;
  const groupNames = (options.groupTotals ?? []).map((key) => ctx.options.ledger.dimensions.find((dimension) => dimension.key === key)?.label ?? key);
  const toggle = (list: readonly string[], value: string, on: boolean): string[] => (on ? [...list.filter((held) => held !== value), value] : list.filter((held) => held !== value));

  const apply = (): void => {
    // R-BUD-72: each field is checked; the first that does not read is named and nothing is applied.
    if (from !== '' && !isMonthKey(from)) return setProblem({ field: 'from', text: t('budget.pivot.filters.problem.month') });
    if (to !== '' && !isMonthKey(to)) return setProblem({ field: 'to', text: t('budget.pivot.filters.problem.month') });
    const months = tryDetailedMonths(detailed, 0, options.detailedMax);
    if (!months.ok) return setProblem({ field: 'detailed', text: t(options.detailedMax ? 'budget.pivot.filters.problem.detailedMax' : 'budget.pivot.filters.problem.detailed', { max: options.detailedMax ?? 0 }) });
    const wanted = tryVersion(version, options.versionMax);
    if (!wanted.ok) return setProblem({ field: 'version', text: t(options.versionMax ? 'budget.pivot.filters.problem.versionMax' : 'budget.pivot.filters.problem.version', { max: options.versionMax ?? 0 }) });
    if (currencies.length > 0 && currency !== (model.display?.shown ?? model.currency)) {
      // R-VAR-59: a currency without a rate cannot be chosen: the view stays in its currency.
      const chosen = chooseDisplayCurrency(servicesOf(app), model.projectId, currency);
      if (!chosen.ok) return setProblem({ field: 'currency', text: `${app.say(chosen.refusal)} ${t('budget.pivot.filters.currencyKept', { currency: model.display?.shown ?? model.currency })}` });
    }
    const versions = { ...state.versions };
    if (wanted.value > 0) versions[model.projectId] = String(wanted.value); else delete versions[model.projectId];
    let [first, last] = [from === '' ? null : (from as MonthKey), to === '' ? null : (to as MonthKey)];
    if (first && last && last < first) [first, last] = [last, first];
    onApply({
      ...state, from: first, to: last, detailed: months.value, depth: depth >= model.levels.length ? 0 : depth, pastByYear, total, groups,
      filter: Object.fromEntries(Object.entries(filter).filter(([, values]) => values.length > 0)),
      // C-BUD-12: every type ticked is no filter at all.
      types: chosenTypes(types, model.types.map((type) => type.code)), status, versions,
    });
  };
  const field = (key: string, label: string, control: JSX.Element): JSX.Element => (
    <label class="field__label pivot-filters__field" data-field={key}>{label}{' '}{control}
      {problem?.field === key ? <span role="alert" class="pivot-problem" data-testid="pivot-filters-problem">{problem.text}</span> : null}
    </label>
  );
  const check = (id: string, label: string, checked: boolean, onChange: (on: boolean) => void): JSX.Element => (
    <label class="pivot-filters__check"><input type="checkbox" checked={checked} onChange={(event) => onChange((event.target as HTMLInputElement).checked)} data-testid={id} />{' '}{label}</label>
  );
  const needle = search.trim().toUpperCase();
  return (
    <Dialog
      title={t('budget.pivot.filters.title')} onClose={onClose} wide testId="pivot-filters"
      footer={<>
        <Button onClick={onClose}>{t('kit.cancel')}</Button>
        <Button variant="primary" onClick={apply}><span data-autofocus data-testid="pivot-filters-apply">{t('budget.pivot.filters.apply')}</span></Button>
      </>}
    >
      <div class="pivot-filters">
        <fieldset class="pivot-filters__group">
          <legend>{t('budget.pivot.filters.period')}</legend>
          {field('from', t('budget.pivot.filters.from'), <input type="month" class="input" value={from} onInput={(event) => setFrom(text(event))} data-testid="pivot-filters-start" />)}
          {field('to', t('budget.pivot.filters.to'), <input type="month" class="input" value={to} onInput={(event) => setTo(text(event))} data-testid="pivot-filters-end" />)}
          <p class="muted">{t('budget.pivot.filters.periodHelp')}</p>
          {field('detailed', t('budget.pivot.filters.detailed'), <input class="input input--numeric" value={detailed} placeholder={String(model.detailed)} onInput={(event) => setDetailed(text(event))} data-testid="pivot-filters-detailed" />)}
          {check('pivot-filters-past', t('budget.pivot.filters.pastByYear'), pastByYear, setPastByYear)}
        </fieldset>
        <fieldset class="pivot-filters__group">
          <legend>{t('budget.pivot.filters.rows')}</legend>
          {field('depth', t('budget.pivot.filters.level'), (
            <select class="input" value={String(depth)} onChange={(event) => setDepth(Number(text(event)))} data-testid="pivot-filters-level">
              {model.levels.map((level, index) => <option key={level.key} value={String(index + 1)}>{level.label}</option>)}
            </select>
          ))}
          {check('pivot-filters-total', t('budget.pivot.filters.total'), total, setTotal)}
          {groupNames.length > 0 ? check('pivot-filters-groups', t('budget.pivot.filters.groups', { names: groupNames.join(t('budget.pivot.summary.and')) }), groups, setGroups) : null}
          {hasVersions ? field('version', t('budget.pivot.filters.version'), <input class="input input--numeric" value={version} placeholder={t('budget.pivot.summary.versionActive')} onInput={(event) => setVersion(text(event))} data-testid="pivot-filters-version" />) : null}
          {currencies.length > 0 ? field('currency', t('budget.pivot.filters.currency'), (
            <select class="input" value={currency} onChange={(event) => setCurrency(text(event))} data-testid="pivot-filters-currency">
              {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          )) : null}
          {currencies.length > 0 ? <p class="muted">{t('budget.pivot.filters.currencyHelp')}</p> : null}
        </fieldset>
        {filterKeys.map((key) => {
          const dimension = ctx.options.ledger.dimensions.find((candidate) => candidate.key === key);
          if (!dimension?.list) return null;
          const kept = filter[key] ?? [];
          return (
            <fieldset class="pivot-filters__group" key={key}>
              <legend>{dimension.label}</legend>
              <p class="muted">{t('budget.pivot.filters.noneIsAll')}</p>
              <div class="pivot-filters__list">
                {ctx.lists.values(dimension.list).map((value) => check(`pivot-filters-value-${key}-${value.value}`, value.label || value.value, kept.includes(value.value), (on) => setFilter({ ...filter, [key]: toggle(kept, value.value, on) })))}
              </div>
            </fieldset>
          );
        })}
        {itemFilter ? (
          <fieldset class="pivot-filters__group">
            <legend>{t('budget.pivot.filters.items')}</legend>
            {field('status', t('budget.pivot.summary.status'), (
              <select class="input" value={status} onChange={(event) => setStatus(text(event) as StatusClass)} data-testid="pivot-filters-status">
                {STATUS_CLASSES.map((held) => <option key={held} value={held}>{t(`budget.pivot.status.${held}`)}</option>)}
              </select>
            ))}
            {model.types.length === 0 ? <p class="muted">{t('budget.pivot.filters.noTypes')}</p> : (
              <>
                <p class="muted">{t('budget.pivot.filters.typesHelp')}</p>
                <input class="input" type="search" value={search} placeholder={t('kit.search')} aria-label={t('kit.search')} onInput={(event) => setSearch(text(event))} data-testid="pivot-filters-search" />
                <div class="pivot-filters__list">
                  {/* The ticks of the lines the search hides are kept. */}
                  {model.types.filter((type) => needle === '' || type.label.toUpperCase().includes(needle)).map((type) => check(`pivot-filters-item-type-${type.code}`, type.label, types.some((code) => code.toUpperCase() === type.code.toUpperCase()), (on) => setTypes(toggle(types, type.code, on))))}
                </div>
              </>
            )}
          </fieldset>
        ) : null}
      </div>
    </Dialog>
  );
}
