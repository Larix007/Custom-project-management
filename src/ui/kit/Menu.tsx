// Menus drawn from the lines the command registry prepares (architecture
// § 5.3): a disabled entry stays visible and says why; in read-only mode a
// "Read-only: <reason>" line heads the menu (R-APP-16, R-APP-32).
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import type { MenuItem } from '../../application/commands';
import { Button, type ButtonVariant } from './Button';
import { letterIndex, listKeyIndex } from './choices';
import type { IconName } from './icons';
import { Shortcut } from './KeyCap';
import { Popover, type Anchor } from './Popover';

export interface MenuProps {
  items: readonly MenuItem[];
  onRun(id: string): void;
  onClose(): void;
  /** The line shown first: "Read-only: <reason>". */
  header?: string;
  label: string;
  /** Opened by the up arrow: the last line is the active one. */
  fromEnd?: boolean;
}

export function Menu({ items, onRun, onClose, header, label, fromEnd }: MenuProps): JSX.Element {
  const commands = items.flatMap((item, index) => (item.kind === 'command' ? [index] : []));
  const [active, setActive] = useState(() => {
    const order = fromEnd ? [...commands].reverse() : commands;
    return order.find((index) => (items[index] as { enabled: boolean }).enabled) ?? order[0] ?? -1;
  });
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.focus();
  }, []);
  const run = (item: MenuItem): void => {
    if (item.kind !== 'command' || !item.enabled) return;
    onClose();
    onRun(item.id);
  };
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    const plain = event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    const moved = listKeyIndex(event.key, commands.length, commands.indexOf(active), 'vertical')
      ?? (plain ? letterIndex(commands.map((index) => (items[index] as { label: string }).label), event.key, commands.indexOf(active)) : null);
    if (moved !== null) {
      setActive(commands[moved] ?? -1);
      event.preventDefault();
    } else if (event.key === 'Enter' || event.key === ' ') {
      const item = items[active];
      if (item) run(item);
      event.preventDefault();
    } else if (event.key === 'Tab') {
      onClose();
    }
  };
  return (
    <div ref={root} class="menu" role="menu" aria-label={label} aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined} tabIndex={-1} onKeyDown={onKeyDown}>
      {header ? <div class="menu__header" role="note">{header}</div> : null}
      {items.map((item, index) => (item.kind === 'separator' ? <div key={`s${index}`} class="menu__separator" role="separator" /> : (
        <button
          key={item.id} id={`${id}-${index}`} type="button" role="menuitem" class="menu__item" tabIndex={-1} data-command={item.id}
          aria-disabled={item.enabled ? undefined : 'true'} data-active={index === active ? 'true' : 'false'}
          title={item.enabled ? undefined : item.reason}
          onMouseEnter={() => setActive(index)} onClick={() => run(item)}
        >
          <span class="menu__label">
            {item.label}
            {!item.enabled && item.reason ? <span class="menu__reason">{item.reason}</span> : null}
          </span>
          {item.shortcut ? <Shortcut keys={item.shortcut} /> : null}
        </button>
      )))}
    </div>
  );
}

export interface MenuButtonProps extends Omit<MenuProps, 'onClose' | 'items'> {
  /** Read when the menu opens: the state of the commands is the state at that moment. */
  items(): readonly MenuItem[];
  icon?: IconName;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  /** Text of the button; without it the button shows its icon only. */
  text?: string;
  testId?: string;
}

/** A button that opens a menu under itself. */
export function MenuButton({ items, onRun, header, label, icon, variant, size, text, testId }: MenuButtonProps): JSX.Element {
  const [open, setOpen] = useState<readonly MenuItem[] | null>(null);
  const [fromEnd, setFromEnd] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const close = (): void => {
    setOpen(null);
    button.current?.focus();
  };
  return (
    <>
      <Button
        icon={icon} variant={variant} size={size} aria-haspopup="menu" aria-expanded={open !== null} aria-label={text ? undefined : label}
        title={text ? undefined : label} data-testid={testId} buttonRef={(element) => { button.current = element; }}
        onClick={() => { setFromEnd(false); setOpen(open ? null : items()); }}
        onKeyDown={(event) => {
          // A closed menu button opens on the arrows, as every menu does (F-APP-39).
          if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
          event.preventDefault();
          setFromEnd(event.key === 'ArrowUp');
          setOpen(items());
        }}
      >
        {text}
      </Button>
      {open ? (
        <Popover anchor={button.current} onClose={close}>
          <Menu items={open} onRun={onRun} onClose={close} header={header} label={label} fromEnd={fromEnd} />
        </Popover>
      ) : null}
    </>
  );
}

export interface ContextMenuProps extends MenuProps {
  /** Where the user clicked. */
  at: Anchor;
}

/** The menu of a right click, opened where the pointer is. */
export function ContextMenu({ at, ...menu }: ContextMenuProps): JSX.Element | null {
  if (!at) return null;
  return (
    <Popover anchor={at} onClose={menu.onClose}>
      <Menu {...menu} />
    </Popover>
  );
}
