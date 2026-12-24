// A floating panel anchored to an element or to a point, kept inside the
// window, closed by Escape or by a click outside.
import { createPortal, type ComponentChildren, type JSX, type AriaRole } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { layerHost, pushLayer } from './layers';
import { placePanel } from './place';

export type Anchor = Element | { x: number; y: number } | null;

export interface PopoverProps {
  anchor: Anchor;
  onClose(): void;
  children: ComponentChildren;
  /** The panel is at least as wide as its anchor (select lists). */
  matchWidth?: boolean;
  align?: 'start' | 'end';
  class?: string;
  role?: AriaRole;
  label?: string;
}

function rectOf(anchor: Exclude<Anchor, null>): { left: number; top: number; right: number; bottom: number; width: number } {
  if (anchor instanceof Element) {
    const rect = anchor.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width };
  }
  return { left: anchor.x, top: anchor.y, right: anchor.x, bottom: anchor.y, width: 0 };
}

export function Popover({ anchor, onClose, children, matchWidth, align = 'start', class: extra, role, label }: PopoverProps): JSX.Element | null {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    if (!anchor || !panel.current) return;
    const place = (): void => {
      if (!panel.current) return;
      const size = panel.current.getBoundingClientRect();
      setPosition(placePanel(rectOf(anchor), size, { width: window.innerWidth, height: window.innerHeight }, align));
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, align, children]);

  useEffect(() => {
    if (!anchor) return;
    const pop = pushLayer(() => closeRef.current());
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      if (!target || panel.current?.contains(target)) return;
      if (anchor instanceof Element && anchor.contains(target)) return;
      closeRef.current();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      pop();
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [anchor]);

  if (!anchor) return null;
  const minWidth = matchWidth ? rectOf(anchor).width : undefined;
  return createPortal(
    <div
      ref={panel} class={`popover${extra ? ` ${extra}` : ''}`} role={role} aria-label={label}
      style={{
        left: `${position?.left ?? 0}px`, top: `${position?.top ?? 0}px`, minWidth: minWidth ? `${minWidth}px` : undefined,
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      {children}
    </div>,
    layerHost(),
  );
}
