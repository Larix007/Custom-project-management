// The panel a column header opens: sort, then a filter by values (check-list
// with search), by conditions on the text, the number or the date, or by
// state (the conditional format of the cells).
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { foldText } from '../../../domain/records/listing';
import { Button } from '../Button';
import { useT } from '../context';
import { focusOnMount, SearchInput } from '../inputs';
import { Segmented } from '../Segmented';
import {
  DATE_OPS, isFilterActive, NUMBER_OPS, TEXT_OPS, type ColumnFilter, type ConditionOp, type ConditionRule, type ConditionType, type DistinctValue,
} from './filter';

export interface FilterPanelProps {
  title: string;
  /** What the conditions compare: texts, numbers or dates. */
  conditionType: ConditionType;
  /** The distinct texts of the column among the rows the OTHER filters keep. */
  values: readonly DistinctValue[];
  /** The distinct states of its cells, when the grid has a conditional format; the label of each. */
  states: readonly DistinctValue[];
  stateLabel(state: string): string;
  filter: ColumnFilter | undefined;
  onFilter(filter: ColumnFilter | undefined): void;
  sortDir: 'asc' | 'desc' | null;
  onSort?(dir: 'asc' | 'desc' | null): void;
  onClose(): void;
}

type Tab = 'values' | 'condition' | 'state';

/** Check boxes drawn at most: beyond, the search narrows the list. */
const MAX_VALUES_SHOWN = 400;
const NO_VALUE: readonly ConditionOp[] = ['blank', 'notBlank'];

function opsOf(type: ConditionType): readonly ConditionOp[] {
  return type === 'number' ? NUMBER_OPS : type === 'date' ? DATE_OPS : TEXT_OPS;
}

function startRules(filter: ColumnFilter | undefined, type: ConditionType): ConditionRule[] {
  if (filter?.kind === 'condition' && filter.type === type && filter.rules.length > 0) return filter.rules.slice(0, 2);
  // The older shapes of a filter open as the conditions they mean.
  if (filter?.kind === 'text') return [{ op: 'contains', value: filter.contains }];
  if (filter?.kind === 'date') return [{ op: 'between', value: filter.from ?? '', value2: filter.to ?? '' }];
  return [{ op: opsOf(type)[0]!, value: '' }];
}

export function GridFilterPanel(props: FilterPanelProps): JSX.Element {
  const t = useT();
  const { title, values, states, filter, onFilter, sortDir, onSort, conditionType } = props;
  const [tab, setTab] = useState<Tab>(filter?.kind === 'condition' || filter?.kind === 'text' || filter?.kind === 'date' ? 'condition' : filter?.kind === 'state' ? 'state' : 'values');
  const [query, setQuery] = useState('');
  const [rules, setRules] = useState<ConditionRule[]>(() => startRules(filter, conditionType));
  const [join, setJoin] = useState<'and' | 'or'>(filter?.kind === 'condition' ? filter.join ?? 'and' : 'and');
  const ops = opsOf(conditionType);

  const checked = useMemo(() => new Set(filter?.kind === 'values' ? filter.values : values.map((value) => value.text)), [filter, values]);
  const matching = useMemo(() => {
    const wanted = foldText(query);
    return wanted.length === 0 ? values : values.filter((value) => foldText(value.text).includes(wanted));
  }, [values, query]);
  const shown = matching.length > MAX_VALUES_SHOWN ? matching.slice(0, MAX_VALUES_SHOWN) : matching;
  const allChecked = matching.every((value) => checked.has(value.text));

  const setChecked = (next: Set<string>): void => {
    const all = values.every((value) => next.has(value.text));
    onFilter(all ? undefined : { kind: 'values', values: Array.from(next) });
  };
  const toggle = (text: string): void => {
    const next = new Set(checked);
    if (next.has(text)) next.delete(text);
    else next.add(text);
    setChecked(next);
  };
  const toggleAll = (): void => {
    // With a search typed, "select all" keeps exactly what the search shows.
    if (query.trim().length > 0 && !allChecked) {
      setChecked(new Set(matching.map((value) => value.text)));
      return;
    }
    const next = new Set(checked);
    for (const value of matching) {
      if (allChecked) next.delete(value.text);
      else next.add(value.text);
    }
    setChecked(next);
  };

  const applyRules = (nextRules: ConditionRule[], nextJoin: 'and' | 'or'): void => {
    setRules(nextRules);
    setJoin(nextJoin);
    const condition: ColumnFilter = { kind: 'condition', type: conditionType, rules: nextRules, join: nextJoin };
    onFilter(isFilterActive(condition) ? condition : undefined);
  };
  const setRule = (index: number, change: Partial<ConditionRule>): void =>
    applyRules(rules.map((rule, at) => (at === index ? { ...rule, ...change } : rule)), join);

  const checkedStates = useMemo(() => new Set(filter?.kind === 'state' ? filter.states : states.map((state) => state.text)), [filter, states]);
  const toggleState = (state: string): void => {
    const next = new Set(checkedStates);
    if (next.has(state)) next.delete(state);
    else next.add(state);
    onFilter(states.every((item) => next.has(item.text)) ? undefined : { kind: 'state', states: Array.from(next) });
  };

  const tabs: { value: Tab; label: string }[] = [
    { value: 'values', label: t('grid.filter.values') }, { value: 'condition', label: t('grid.filter.condition') },
  ];
  if (states.some((state) => state.text !== '')) tabs.push({ value: 'state', label: t('grid.filter.state') });
  const placeholder = conditionType === 'date' ? 'yyyy-mm-dd' : conditionType === 'number' ? '0' : '';

  return (
    <div
      class="filter-panel" role="dialog" aria-label={t('grid.filter', { column: title })} data-grid-ignore="" data-testid="grid-filter-panel"
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.target as HTMLElement).matches('input[type="text"], input[type="search"]')) props.onClose();
      }}
    >
      {onSort ? (
        <div class="filter-panel__sort">
          <Button size="sm" icon="sortAsc" pressed={sortDir === 'asc'} title={t('grid.sortAsc')} aria-label={t('grid.sortAsc')} data-testid="grid-sort-asc" onClick={() => onSort(sortDir === 'asc' ? null : 'asc')}>A→Z</Button>
          <Button size="sm" icon="sortDesc" pressed={sortDir === 'desc'} title={t('grid.sortDesc')} aria-label={t('grid.sortDesc')} data-testid="grid-sort-desc" onClick={() => onSort(sortDir === 'desc' ? null : 'desc')}>Z→A</Button>
        </div>
      ) : null}
      <Segmented options={tabs} value={tab} onChange={(next) => setTab(next)} label={t('grid.filter.kind')} />
      {tab === 'values' ? (
        <>
          <SearchInput value={query} onInput={setQuery} label={t('kit.search')} autoFocus />
          <div class="filter-panel__values">
            <label class="filter-panel__value">
              <input type="checkbox" checked={allChecked} onChange={toggleAll} data-filter-all="" />
              <span><strong>{t(query.trim().length > 0 ? 'grid.filter.selectShown' : 'grid.selectAll')}</strong></span>
            </label>
            {shown.map((value) => (
              <label key={value.text} class="filter-panel__value">
                <input type="checkbox" checked={checked.has(value.text)} onChange={() => toggle(value.text)} data-filter-value={value.text} />
                <span>{value.text === '' ? t('grid.blank') : value.text}</span>
                <span class="filter-panel__count">{value.count}</span>
              </label>
            ))}
            {matching.length > shown.length ? <div class="filter-panel__more">{t('grid.filter.more', { count: matching.length - shown.length })}</div> : null}
          </div>
        </>
      ) : null}
      {tab === 'condition' ? (
        <div class="filter-panel__rules">
          {rules.map((rule, index) => (
            <div key={index} class="filter-panel__rule">
              {index === 1 ? (
                <Segmented
                  options={[{ value: 'and', label: t('grid.filter.and') }, { value: 'or', label: t('grid.filter.or') }]}
                  value={join} onChange={(next) => applyRules(rules, next)} label={t('grid.filter.join')}
                />
              ) : null}
              <select class="input" aria-label={t('grid.filter.operator')} value={rule.op} data-filter-op={index} onChange={(event) => setRule(index, { op: event.currentTarget.value as ConditionOp })}>
                {ops.map((op) => <option key={op} value={op}>{t(`grid.op.${op}`)}</option>)}
              </select>
              {NO_VALUE.includes(rule.op) ? null : (
                <input
                  type="text" class="input" value={rule.value ?? ''} placeholder={placeholder} aria-label={t('grid.filter.value')} data-filter-input={index}
                  autocomplete="off" ref={index === 0 ? focusOnMount : undefined}
                  onInput={(event) => setRule(index, { value: event.currentTarget.value })}
                />
              )}
              {rule.op === 'between' ? (
                <input
                  type="text" class="input" value={rule.value2 ?? ''} placeholder={placeholder} aria-label={t('grid.filter.value2')} data-filter-input2={index}
                  autocomplete="off" onInput={(event) => setRule(index, { value2: event.currentTarget.value })}
                />
              ) : null}
            </div>
          ))}
          {rules.length < 2 ? (
            <Button size="sm" variant="ghost" icon="plus" onClick={() => applyRules([...rules, { op: ops[0]!, value: '' }], join)}>{t('grid.filter.addRule')}</Button>
          ) : (
            <Button size="sm" variant="ghost" icon="close" onClick={() => applyRules(rules.slice(0, 1), join)}>{t('grid.filter.removeRule')}</Button>
          )}
        </div>
      ) : null}
      {tab === 'state' ? (
        <div class="filter-panel__values">
          {states.map((state) => (
            <label key={state.text} class="filter-panel__value">
              <input type="checkbox" checked={checkedStates.has(state.text)} onChange={() => toggleState(state.text)} data-filter-state={state.text} />
              <span>{state.text === '' ? t('grid.filter.noState') : props.stateLabel(state.text)}</span>
              <span class="filter-panel__count">{state.count}</span>
            </label>
          ))}
        </div>
      ) : null}
      <div class="filter-panel__footer">
        <Button
          size="sm" variant="ghost" disabled={!isFilterActive(filter)} data-testid="grid-filter-clear"
          onClick={() => {
            setRules([{ op: ops[0]!, value: '' }]);
            onFilter(undefined);
          }}
        >
          {t('grid.clearFilter')}
        </Button>
        <Button size="sm" variant="primary" onClick={props.onClose}>{t('kit.ok')}</Button>
      </div>
    </div>
  );
}
