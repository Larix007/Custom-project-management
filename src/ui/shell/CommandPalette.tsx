// The command palette (Ctrl K): one field to find a record, go somewhere,
// create something or run a command; Tab on a record lists what can be done
// with it. Entirely usable from the keyboard.
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { createPortal } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { stepIndex } from '../kit/choices';
import { focusOrigin, giveFocusBack } from '../kit/focus-return';
import { Icon } from '../kit/icons';
import { KeyCap, Shortcut } from '../kit/KeyCap';
import { layerHost, pushLayer } from '../kit/layers';
import { useApp, useUi } from './app-context';
import { openAnywhere, paletteEntries, recordActions, type PaletteEntry } from './palette-items';
import { groupPalette, searchPalette } from './palette-model';

export function CommandPalette(): JSX.Element | null {
  const open = useUi((state) => state.palette);
  return open ? <PalettePanel /> : null;
}

function PalettePanel(): JSX.Element {
  const app = useApp();
  const { t } = app;
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  /** Second step: the record whose actions are listed. */
  const [target, setTarget] = useState<PaletteEntry | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = (): void => app.ui.set({ palette: false });

  // With the layout, not after the paint: a key typed right after Ctrl K reaches the field, never the
  // control that had the focus behind (a space would press it), and Escape closes at once.
  // F-APP-39: closed, the focus goes back to the control it was opened from.
  const box = useRef<HTMLDivElement>(null);
  const [origin] = useState(focusOrigin);
  useLayoutEffect(() => {
    const pop = pushLayer(close);
    return () => {
      pop();
      giveFocusBack(origin, box.current);
    };
  }, []);
  useLayoutEffect(() => input.current?.focus(), [target]);

  const all = useMemo(() => paletteEntries(app), []);
  const actions = useMemo(
    () => (target && target.action.type === 'record' ? recordActions(app, target.action.entity, target.action.id) : []),
    [target],
  );
  const shown = useMemo(() => searchPalette(target ? actions : all, query) as PaletteEntry[], [all, actions, target, query]);
  const groups = target ? [{ kind: 'command' as const, items: shown }] : groupPalette(shown);
  const current = shown[Math.min(active, shown.length - 1)];

  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, shown]);

  const run = (entry: PaletteEntry | undefined): void => {
    if (!entry) return;
    if (entry.disabled !== undefined) {
      // A greyed entry says why instead of doing nothing.
      if (entry.disabled.length > 0) app.notifier.note(entry.disabled, { level: 'warning' });
      return;
    }
    close();
    const action = entry.action;
    if (action.type === 'navigate') action.run();
    else if (action.type === 'record') openAnywhere(app, action.entity, action.id);
    else void app.run(action.id, action.args ? { args: action.args } : undefined);
  };

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLInputElement>): void => {
    switch (event.key) {
      case 'ArrowDown': case 'ArrowUp':
        setActive(stepIndex(shown.length, Math.min(active, shown.length - 1), event.key === 'ArrowDown' ? 1 : -1));
        break;
      case 'Enter':
        run(current);
        break;
      case 'Tab':
        // Tab on a record: what can be done with it.
        if (!target && current?.kind === 'record' && !event.shiftKey) {
          setTarget(current);
          setQuery('');
          setActive(0);
        } else if (target && event.shiftKey) {
          setTarget(null);
          setActive(0);
        }
        break;
      case 'Backspace':
        if (!target || query.length > 0) return;
        setTarget(null);
        setActive(0);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const heading: Record<string, string> = {
    create: t('palette.create'), navigate: t('palette.navigate'), command: target ? t('palette.actions') : t('palette.commands'), record: t('palette.records'),
  };
  let position = -1;
  return createPortal(
    <div class="scrim scrim--top" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div ref={box} class="palette" role="dialog" aria-modal="true" aria-label={t('common.search')} data-testid="palette">
        <div class="palette__field">
          <Icon name="search" />
          {target ? <span class="palette__target">{target.title}</span> : null}
          <input
            ref={input} type="text" class="palette__input" value={query} role="combobox" aria-expanded="true" aria-controls="palette-list"
            aria-activedescendant={current ? `palette-${shown.indexOf(current)}` : undefined} autocomplete="off" spellcheck={false}
            placeholder={target ? t('palette.actionsPlaceholder') : t('palette.placeholder')} data-testid="palette-input"
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <KeyCap>Esc</KeyCap>
        </div>
        <div class="palette__list" id="palette-list" role="listbox" ref={list} aria-label={t('common.search')}>
          {shown.length === 0 ? <div class="palette__empty">{query.trim().length > 0 ? t('palette.nothing', { query: query.trim() }) : t('palette.hintEmpty')}</div> : null}
          {groups.map((group) => (
            <div key={group.kind} role="group" aria-label={heading[group.kind]}>
              <div class="palette__heading">{heading[group.kind]}</div>
              {group.items.map((item) => {
                position += 1;
                const index = position;
                const entry = item as PaletteEntry;
                return (
                  <div
                    key={entry.id} id={`palette-${index}`} role="option" class="palette__item" aria-selected={index === Math.min(active, shown.length - 1) ? 'true' : 'false'}
                    aria-disabled={entry.disabled !== undefined ? 'true' : undefined} data-active={index === Math.min(active, shown.length - 1) ? 'true' : 'false'}
                    data-palette-id={entry.id} title={entry.disabled}
                    onMouseMove={() => setActive(index)} onClick={() => run(entry)}
                  >
                    <Icon name={entry.kind === 'create' ? 'plus' : entry.kind === 'navigate' ? 'chevronRight' : entry.kind === 'record' ? 'list' : 'command'} size="sm" />
                    <span class="palette__title">{entry.title}</span>
                    {entry.subtitle ? <span class="palette__subtitle">{entry.subtitle}</span> : null}
                    {entry.disabled ? <span class="palette__reason">{entry.disabled}</span> : null}
                    {entry.shortcut ? <Shortcut keys={entry.shortcut} /> : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <footer class="palette__footer">
          <span><KeyCap>↑</KeyCap><KeyCap>↓</KeyCap> {t('palette.hintMove')}</span>
          <span><KeyCap>↵</KeyCap> {t(target ? 'palette.hintRun' : 'palette.hintOpen')}</span>
          {target ? <span><KeyCap>⌫</KeyCap> {t('palette.hintBack')}</span> : <span><KeyCap>Tab</KeyCap> {t('palette.hintActions')}</span>}
        </footer>
      </div>
    </div>,
    layerHost(),
  );
}
