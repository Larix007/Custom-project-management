// A form generated from setting definitions (architecture § 8 bis D): the
// settings gathered by group, a search box, an editor that fits the kind of
// each one, and "restore the default" on those that were changed. It serves
// the preferences of a user and the settings of the workspace alike: the
// caller gives the definitions and stores what is entered.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { settingChoices, settingParts, settingSeparator, type SettingChoice } from '../../domain/model/preferences';
import type { ListLookup } from '../../domain/model/reading';
import type { FieldDef, SettingDef } from '../../domain/model/schema';
import { editText, parseEntry } from '../../domain/records/entry';
import { foldText } from '../../domain/records/listing';
import { Button, IconButton } from './Button';
import { useFormats, useT } from './context';
import { EmptyState } from './EmptyState';
import { ColorInput, DateInput, NumberInput, SearchInput, TextInput } from './inputs';
import { MultiSelect, Select } from './Select';
import { Toggle } from './Segmented';

export interface SettingsFormProps {
  defs: readonly SettingDef[];
  /** The value in force: the stored one, else the default. */
  value(key: string): unknown;
  /** True when the setting differs from its default. */
  isStored(key: string): boolean;
  /** Stores a value; answers with what is wrong with it, if anything. */
  onSet(key: string, value: unknown): string | void;
  onReset(key: string): void;
  lists: ListLookup;
  /** What a setting that names records offers (`options.entity`): the records of the workspace, picked and never typed (C-DAT-settings). */
  records?(entity: string): SettingChoice[] | undefined;
  /**
   * The command a setting is changed by (`options.command`) when a plain write would leave the rest of the workspace behind — a default
   * currency, whose rates are recomputed with it: the row shows the value and this button.
   */
  command?(id: string): { label: string; run(): void } | undefined;
  /** Why nothing can be changed (a read-only workspace). */
  locked?: string;
  /** What a group is called on screen, when the workspace names it (`settings.group.<key>`); its key otherwise. */
  groupLabel?(group: string): string;
  /** Name of the group of the settings that name none. */
  generalLabel: string;
  testId?: string;
}

/** True for a setting a generated form can edit: a structured value has its own editor elsewhere. */
export function isPlainSetting(def: SettingDef): boolean {
  return def.kind !== 'json' && def.options?.hidden !== true;
}

function asField(def: SettingDef): FieldDef {
  return { key: def.key, label: def.label, kind: def.kind, list: def.list, min: def.min, max: def.max };
}

interface RowProps extends Omit<SettingsFormProps, 'defs' | 'groupLabel' | 'generalLabel' | 'testId'> {
  def: SettingDef;
}

function SettingRow({ def, value, isStored, onSet, onReset, lists, records, command, locked }: RowProps): JSX.Element {
  const t = useT();
  const formats = useFormats();
  const field = asField(def);
  const current = value(def.key);
  const stored = isStored(def.key);
  const [text, setText] = useState(() => editText(field, current, { lists }));
  const [problem, setProblem] = useState('');
  // The value changed elsewhere (a reset, an undo): the editor follows.
  useEffect(() => {
    setText(editText(field, current, { lists }));
    setProblem('');
  }, [JSON.stringify(current ?? null)]);
  const id = `setting-${def.key}`;
  const store = (next: unknown): void => setProblem(onSet(def.key, next) ?? '');
  const commit = (): void => {
    if (text === editText(field, current, { lists })) return;
    const read = parseEntry(field, text, { lists, monthFirst: formats.monthFirst });
    if (!read.ok) setProblem(read.problem);
    else store(read.value);
  };
  const onKeyDown = (event: { key: string; preventDefault(): void }): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    commit();
  };
  const entity = typeof def.options?.entity === 'string' ? def.options.entity : undefined;
  const choices = settingChoices(def) ?? (entity ? records?.(entity) : undefined);
  const through = typeof def.options?.command === 'string' ? command?.(def.options.command) : undefined;
  const separator = settingSeparator(def);
  const typed = { id, value: text, onInput: setText, onBlur: commit, onKeyDown, invalid: problem.length > 0, readOnly: locked !== undefined, describedBy: def.help ? `${id}-help` : undefined };
  let editor: JSX.Element;
  if (through) {
    const shown = choices?.find((choice) => choice.value === current)?.label ?? editText(field, current, { lists });
    editor = <span class="setting__through"><output id={id} aria-describedby={def.help ? `${id}-help` : undefined}>{shown}</output><Button size="sm" onClick={through.run} data-testid={`setting-change-${def.key}`}>{through.label}</Button></span>;
  } else if (def.kind === 'bool') {
    editor = <Toggle id={id} checked={current === true} onChange={store} label={def.label} hideLabel disabled={locked !== undefined} />;
  } else if (choices && separator !== undefined) {
    // Several of the choices, kept as one text (the rows a chart draws): picked, never typed.
    editor = <MultiSelect id={id} label={def.label} choices={choices} value={settingParts(def, current)} onChange={(next) => store(next.join(separator))} disabled={locked !== undefined} describedBy={def.help ? `${id}-help` : undefined} />;
  } else if (choices) {
    editor = <Select id={id} label={def.label} choices={choices} value={typeof current === 'string' ? current : null} onChange={(next) => (next !== null || entity ? store(next) : undefined)} clearable={entity !== undefined} disabled={locked !== undefined} />;
  } else if (def.kind === 'multilist') {
    const offered = lists.offered(def.list ?? '', current).map((item) => ({ value: item.value, label: lists.label(def.list ?? '', item.value), color: item.color }));
    editor = <MultiSelect id={id} label={def.label} choices={offered} value={Array.isArray(current) ? current.map(String) : []} onChange={store} disabled={locked !== undefined} describedBy={def.help ? `${id}-help` : undefined} />;
  } else if (def.kind === 'list') {
    const offered = lists.offered(def.list ?? '', current).map((item) => ({ value: item.value, label: lists.label(def.list ?? '', item.value), color: item.color }));
    editor = <Select id={id} label={def.label} choices={offered} value={typeof current === 'string' ? current : null} onChange={store} clearable disabled={locked !== undefined} />;
  } else if (def.kind === 'integer' || def.kind === 'number' || def.kind === 'percent' || def.kind === 'money') {
    editor = <NumberInput {...typed} />;
  } else if (def.kind === 'date') {
    editor = <DateInput {...typed} />;
  } else if (def.kind === 'color') {
    editor = <ColorInput {...typed} />;
  } else {
    editor = <TextInput {...typed} multiline={def.kind === 'longtext'} />;
  }
  return (
    <div class={`setting${stored ? ' setting--changed' : ''}`} data-testid={`setting-${def.key}`} data-changed={stored ? 'true' : 'false'}>
      <div class="setting__texts">
        <label class="setting__label" for={id}>{def.label}</label>
        {def.help ? <p class="setting__help" id={`${id}-help`}>{def.help}</p> : null}
        {problem ? <p class="setting__problem" role="alert">{problem}</p> : null}
      </div>
      <div class="setting__editor">{editor}</div>
      <IconButton
        icon="restore" label={t('settings.restoreDefault')} disabled={locked ?? (stored ? false : t('settings.isDefault'))}
        onClick={() => onReset(def.key)} data-testid={`setting-reset-${def.key}`}
      />
    </div>
  );
}

export function SettingsForm(props: SettingsFormProps): JSX.Element {
  const t = useT();
  const [filter, setFilter] = useState('');
  const wanted = foldText(filter.trim());
  const nameOf = (def: SettingDef): string => (def.group === undefined ? props.generalLabel : props.groupLabel?.(def.group) ?? def.group);
  const shown = props.defs.filter(isPlainSetting).filter((def) =>
    wanted.length === 0 || [def.label, def.help ?? '', nameOf(def)].some((text) => foldText(text).includes(wanted)));
  const groups: { name: string; defs: SettingDef[] }[] = [];
  for (const def of shown) {
    const name = nameOf(def);
    const group = groups.find((candidate) => candidate.name === name);
    if (group) group.defs.push(def);
    else groups.push({ name, defs: [def] });
  }
  const changed = props.defs.filter(isPlainSetting).filter((def) => props.isStored(def.key)).length;
  return (
    <div class="settings" data-testid={props.testId}>
      <div class="settings__bar">
        <div class="settings__search"><SearchInput value={filter} onInput={setFilter} label={t('settings.search')} placeholder={t('settings.search')} /></div>
        <span class="muted" data-testid="settings-changed">{t('settings.changedCount', { count: changed })}</span>
      </div>
      {groups.length === 0 ? <EmptyState title={t('kit.noMatch')} /> : null}
      {groups.map((group) => (
        <section key={group.name} class="card settings__group" aria-label={group.name}>
          <h2 class="card__title">{group.name}</h2>
          {group.defs.map((def) => (
            <SettingRow
              key={def.key} def={def} value={props.value} isStored={props.isStored} onSet={props.onSet} onReset={props.onReset}
              lists={props.lists} records={props.records} command={props.command} locked={props.locked}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
