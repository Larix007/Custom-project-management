// Tabs with arrow-key navigation.
import type { JSX, TargetedKeyboardEvent } from 'preact';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

export interface TabsProps {
  tabs: readonly TabItem[];
  active: string;
  onChange(id: string): void;
  label: string;
  class?: string;
}

export function Tabs({ tabs, active, onChange, label, class: extra }: TabsProps): JSX.Element {
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const index = tabs.findIndex((tab) => tab.id === active);
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    if (!next) return;
    onChange(next.id);
    event.preventDefault();
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[tabs.indexOf(next)]?.focus();
  };
  return (
    <div class={`tabs${extra ? ` ${extra}` : ''}`} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id} type="button" role="tab" class="tabs__tab" data-tab={tab.id}
          aria-selected={tab.id === active ? 'true' : 'false'} tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined ? <span class="tabs__count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
