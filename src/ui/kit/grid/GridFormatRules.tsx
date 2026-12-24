// The editor of the conditional formats the user writes for a grid, in the
// panel of the columns: a column (or all of them), a condition, the name of
// the state and its colours. The rules are part of the view (a saved view
// keeps them) and the state of a rule is one the filter of its column offers.
import type { JSX } from 'preact';
import { Button } from '../Button';
import { conditionTypeOf, DATE_OPS, NUMBER_OPS, TEXT_OPS, type ConditionOp } from './filter';
import { ANY_COLUMN, MAX_FORMAT_RULES, moveRule, newFormatRule, withoutRule, withRule, type FormatRule } from './format-rules';
import type { GridRuntime } from './runtime';

const BLANK_COLOR = '#000000';

export function GridFormatRules<R>({ rt }: { rt: GridRuntime<R> }): JSX.Element {
  const { t, model } = rt;
  const rules = model.view.formats ?? [];
  const columns = [...model.columns, ...model.hiddenColumns];
  const write = (next: FormatRule[]): void => model.setView((view) => {
    const { formats: _formats, ...rest } = view;
    return next.length > 0 ? { ...rest, formats: next } : rest;
  });
  const change = (rule: FormatRule, patch: Partial<FormatRule>): void => write(withRule(rules, { ...rule, ...patch }));
  const opsOf = (rule: FormatRule): readonly ConditionOp[] => {
    const column = model.columnById.get(rule.columnId);
    const type = column ? conditionTypeOf(column.kind) : 'text';
    return type === 'number' ? [...NUMBER_OPS, 'contains'] : type === 'date' ? DATE_OPS : TEXT_OPS;
  };
  const add = (): void => {
    const taken = new Set(rules.map((rule) => rule.id));
    let n = rules.length + 1;
    while (taken.has(`r${n}`)) n += 1;
    const first = model.columns[0];
    write(withRule(rules, newFormatRule(`r${n}`, first?.id ?? ANY_COLUMN, first ? conditionTypeOf(first.kind) : 'text')));
  };

  return (
    <div class="format-rules" data-testid="grid-format-rules">
      <div class="format-rules__head">
        <span>{t('grid.rules.title')}</span>
        <Button size="sm" variant="ghost" icon="plus" disabled={rules.length >= MAX_FORMAT_RULES} onClick={add} data-testid="grid-rule-add">{t('grid.rules.add')}</Button>
      </div>
      {rules.length === 0 ? <p class="format-rules__help">{t('grid.rules.none')}</p> : <p class="format-rules__help">{t('grid.rules.help')}</p>}
      <div class="format-rules__list">
        {rules.map((rule, index) => {
          const n = index + 1;
          const ops = opsOf(rule);
          const needsValue = rule.op !== 'blank' && rule.op !== 'notBlank';
          return (
            <div key={rule.id} class="format-rules__rule" data-rule={rule.id}>
              <select
                class="input" aria-label={t('grid.rules.column', { n })} value={rule.columnId} data-rule-column={rule.id}
                onChange={(event) => change(rule, { columnId: event.currentTarget.value })}
              >
                <option value={ANY_COLUMN}>{t('grid.rules.anyColumn')}</option>
                {columns.map((column) => <option key={column.id} value={column.id}>{column.title.replace(/\s+/g, ' ')}</option>)}
              </select>
              <select
                class="input" aria-label={t('grid.rules.op', { n })} value={ops.includes(rule.op) ? rule.op : ops[0]} data-rule-op={rule.id}
                onChange={(event) => change(rule, { op: event.currentTarget.value as ConditionOp })}
              >
                {ops.map((op) => <option key={op} value={op}>{t(`grid.rules.op.${op}`)}</option>)}
              </select>
              {needsValue ? (
                <input
                  class="input" type="text" aria-label={t('grid.rules.value', { n })} value={rule.value ?? ''} data-rule-value={rule.id}
                  onChange={(event) => change(rule, { value: event.currentTarget.value })}
                />
              ) : <span />}
              {rule.op === 'between' ? (
                <input
                  class="input" type="text" aria-label={t('grid.rules.value2', { n })} value={rule.value2 ?? ''}
                  onChange={(event) => change(rule, { value2: event.currentTarget.value })}
                />
              ) : (
                <input
                  class="input" type="text" aria-label={t('grid.rules.name')} placeholder={t('grid.rules.name')} value={rule.name} maxLength={60} data-rule-name={rule.id}
                  onChange={(event) => change(rule, { name: event.currentTarget.value.trim() })}
                />
              )}
              <div class="format-rules__look">
                <input
                  type="color" aria-label={t('grid.rules.background', { n })} title={t('grid.rules.background', { n })} value={rule.background ?? '#ffffff'}
                  data-rule-background={rule.id} onChange={(event) => change(rule, { background: event.currentTarget.value })}
                />
                <input
                  type="color" aria-label={t('grid.rules.color', { n })} title={t('grid.rules.color', { n })} value={rule.color ?? BLANK_COLOR}
                  onChange={(event) => change(rule, { color: event.currentTarget.value })}
                />
                <label>
                  <input type="checkbox" checked={rule.bold === true} onChange={() => change(rule, { bold: !rule.bold })} />
                  <span>{t('grid.rules.bold')}</span>
                </label>
                <span style={{ flex: '1 1 auto' }} />
                <Button size="sm" variant="ghost" icon="chevronUp" disabled={index === 0} title={t('grid.rules.up', { n })} aria-label={t('grid.rules.up', { n })} onClick={() => write(moveRule(rules, rule.id, -1))} />
                <Button size="sm" variant="ghost" icon="chevronDown" disabled={index === rules.length - 1} title={t('grid.rules.down', { n })} aria-label={t('grid.rules.down', { n })} onClick={() => write(moveRule(rules, rule.id, 1))} />
                <Button size="sm" variant="ghost" icon="close" title={t('grid.rules.remove', { n })} aria-label={t('grid.rules.remove', { n })} data-rule-remove={rule.id} onClick={() => write(withoutRule(rules, rule.id))} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
