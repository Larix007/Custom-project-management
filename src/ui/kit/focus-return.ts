// Where the focus goes when a floating part of the window (drawer, dialog,
// palette) closes: back to the control that opened it (F-APP-39). The control
// is read when the part is first rendered, before its own fields take the
// focus; a part opened from a menu that closed itself goes back to what had
// the focus on the page before the menu.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { layerHost } from './layers';

/** The last control of the page (outside the floating layers) that had the focus. */
let onPage: HTMLElement | null = null;
let listening = false;

function listen(): void {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('focusin', (event) => {
    const target = event.target as HTMLElement | null;
    if (target && !target.closest('#layers')) onPage = target;
  }, true);
}
listen();

const focused = (): HTMLElement | null => {
  const active = document.activeElement as HTMLElement | null;
  return active && active !== document.body ? active : null;
};

/** What had the focus, to give it back to: the control itself, and the control of the page to fall back on when it is gone. */
export interface FocusOrigin {
  element: HTMLElement | null;
  page: HTMLElement | null;
}

export function focusOrigin(): FocusOrigin {
  return { element: focused(), page: onPage };
}

/** The control that receives the focus back: the opener while it is still there, else the last control of the page. */
export function returnTarget<T extends { isConnected: boolean }>(origin: { element: T | null; page: T | null }): T | null {
  return [origin.element, origin.page].find((element) => element?.isConnected) ?? null;
}

/** Gives the focus back, unless it already went somewhere else: `box` is the part that closes. */
export function giveFocusBack(origin: FocusOrigin, box: Element | null): void {
  const active = focused();
  if (active && !box?.contains(active)) return;
  returnTarget(origin)?.focus({ preventScroll: true });
}

/** A drawer replaced by the next one (previous / next record): the new one takes over the origin and the control used. */
interface HandOver {
  origin: FocusOrigin;
  control?: string;
}
let handOver: HandOver | undefined;

/**
 * The focus of a drawer: it comes in when nothing of its content took it (a list, a history, a record read only), and goes
 * back where it was when the drawer closes. `stay`: a drawer read beside the work (docked) leaves the focus where it is.
 */
export function useDrawerFocus(stay: boolean): (element: HTMLElement | null) => void {
  const box = useRef<HTMLElement | null>(null);
  const [origin] = useState(focusOrigin);
  useLayoutEffect(() => {
    const element = box.current;
    const taken = handOver;
    handOver = undefined;
    const back = taken?.origin ?? origin;
    const again = taken?.control ? element?.querySelector<HTMLElement>(`[data-drawer-control="${taken.control}"]`) : null;
    if (again) again.focus();
    else if (!stay && element && !element.contains(document.activeElement)) element.focus({ preventScroll: true });
    return () => {
      const active = focused();
      if (active && !element?.contains(active)) return;
      const mine: HandOver = { origin: back, control: active?.closest<HTMLElement>('[data-drawer-control]')?.dataset.drawerControl };
      handOver = mine;
      // Another drawer mounted in the same drawing takes over; otherwise the focus goes back to the page.
      queueMicrotask(() => {
        if (handOver !== mine) return;
        handOver = undefined;
        if (layerHost().contains(document.activeElement)) return;
        giveFocusBack(back, element);
      });
    };
  }, []);
  return (element) => { box.current = element; };
}
