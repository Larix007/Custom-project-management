// Tabs with arrow-key navigation, and the panel they show (F-APP-39: a tab names
// its panel, the panel names its tab). In a window too narrow for all of them the
// row scrolls, and a menu at its end lists the ones that do not show: none is lost.
import type { JSX, TargetedKeyboardEvent } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listKeyIndex } from './choices';
import { useT } from './context';
import { MenuButton } from './Menu';
import { hiddenTabs, scrollToShow, type TabBox } from './tab-overflow';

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
  /** The id of the panel the tabs show: `tabPanel(panel, active)` gives that element its attributes. */
  panel: string;
  class?: string;
  /** The classes of a tab when a screen draws its own. */
  tabClass?: (tab: TabItem, active: boolean) => string;
  testId?: (tab: TabItem) => string;
}

const tabId = (panel: string, tab: string): string => `${panel}-tab-${tab}`;

/** The attributes of the element the tabs show. */
export const tabPanel = (panel: string, active: string): { id: string; role: 'tabpanel'; 'aria-labelledby': string } =>
  ({ id: panel, role: 'tabpanel', 'aria-labelledby': tabId(panel, active) });

/** Where the row and its tabs are on screen. */
function boxesOf(row: HTMLElement | null): { row: { left: number; right: number }; tabs: TabBox[] } | null {
  if (!row) return null;
  const box = (element: Element): { left: number; right: number } => {
    const { left, right } = element.getBoundingClientRect();
    return { left, right };
  };
  return { row: box(row), tabs: [...row.querySelectorAll<HTMLElement>('[role="tab"]')].map((tab) => ({ id: tab.dataset.tab ?? '', ...box(tab) })) };
}

export function Tabs({ tabs, active, onChange, label, panel, class: extra, tabClass, testId }: TabsProps): JSX.Element {
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const index = listKeyIndex(event.key, tabs.length, tabs.findIndex((tab) => tab.id === active), 'horizontal');
    const next = index === null ? undefined : tabs[index];
    if (!next) return;
    onChange(next.id);
    event.preventDefault();
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[tabs.indexOf(next)]?.focus();
  };
  // A screen that shows no tab as active still has one the keyboard reaches.
  const stop = tabs.some((tab) => tab.id === active) ? active : tabs[0]?.id;
  const t = useT();
  const row = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const measure = useCallback((): void => {
    const boxes = boxesOf(row.current);
    const next = boxes ? hiddenTabs(boxes.row, boxes.tabs) : [];
    setHidden((before) => (before.join('\n') === next.join('\n') ? before : next));
  }, []);
  // The row is measured again when its room changes; the active tab always shows whole.
  const names = tabs.map((tab) => `${tab.id}=${tab.label}`).join('\n');
  useLayoutEffect(() => {
    const boxes = boxesOf(row.current);
    const shown = boxes?.tabs.find((tab) => tab.id === active);
    if (boxes && shown) row.current!.scrollLeft += scrollToShow(boxes.row, shown);
    measure();
  }, [active, names, hidden.length > 0]);
  useEffect(() => {
    if (typeof ResizeObserver !== 'function' || !row.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(row.current);
    return () => observer.disconnect();
  }, [measure]);
  const list = (
    <div
      ref={row} class={tabClass ? extra : `tabs${hidden.includes(tabs[0]?.id ?? '') ? ' tabs--before' : ''}${hidden.includes(tabs.at(-1)?.id ?? '') ? ' tabs--after' : ''}`} role="tablist" aria-label={label}
      onKeyDown={onKeyDown} onScroll={measure}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id} id={tabId(panel, tab.id)} type="button" role="tab" class={tabClass ? tabClass(tab, tab.id === active) : 'tabs__tab'} data-tab={tab.id}
          aria-selected={tab.id === active ? 'true' : 'false'} aria-controls={panel} tabIndex={tab.id === stop ? 0 : -1}
          data-testid={testId?.(tab)} onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined ? <span class="tabs__count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
  if (tabClass) return list;
  return (
    <div class={`tabs-row${extra ? ` ${extra}` : ''}`}>
      {list}
      {hidden.length > 0 ? (
        <MenuButton
          items={() => tabs.filter((tab) => hidden.includes(tab.id)).map((tab) => ({ kind: 'command', id: tab.id, label: tab.label, enabled: true }))}
          onRun={onChange} label={label} text={t('kit.tabs.more', { count: hidden.length })} icon="chevronDown" size="sm" variant="ghost" testId={`${panel}-more`}
        />
      ) : null}
    </div>
  );
}
