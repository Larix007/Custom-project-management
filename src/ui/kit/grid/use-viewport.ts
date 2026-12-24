// What the grid needs from the page to draw only what is seen: the scroll
// position and the size of its viewport. A scroll re-draws the grid only
// when the window of rows or of columns changes.
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

export interface Viewport {
  top: number;
  left: number;
  width: number;
  height: number;
}

const START: Viewport = { top: 0, left: 0, width: 960, height: 480 };

/**
 * `windowKey` names the rows and columns a viewport draws: while it stays
 * the same, scrolling changes nothing to what is drawn and nothing is rendered.
 */
export function useViewport(container: RefObject<HTMLElement | null>, windowKey: (viewport: Viewport) => string): { viewport: Viewport; onScroll(): void } {
  const [viewport, setViewport] = useState<Viewport>(START);
  const key = useRef('');
  const keyOf = useRef(windowKey);
  keyOf.current = windowKey;
  key.current = windowKey(viewport);

  const read = (force: boolean): void => {
    const element = container.current;
    if (!element) return;
    const next = { top: element.scrollTop, left: element.scrollLeft, width: element.clientWidth, height: element.clientHeight };
    const nextKey = keyOf.current(next);
    if (!force && nextKey === key.current) return;
    key.current = nextKey;
    setViewport(next);
  };

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    read(true);
    const observer = new ResizeObserver(() => read(true));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { viewport, onScroll: () => read(false) };
}
