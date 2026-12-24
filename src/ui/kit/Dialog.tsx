// Modal dialog (R-APP-68): one default button, on the confirmation and never
// on a destructive answer; Cancel = Escape = the cross and changes nothing;
// the focus stays inside and goes back where it was.
import { createPortal, type ComponentChildren, type JSX, type TargetedKeyboardEvent } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useT } from './context';
import { Icon } from './icons';
import { layerHost, pushLayer } from './layers';
import type { Level } from './notify';

export interface DialogProps {
  title: string;
  level?: Level | 'question';
  onClose(): void;
  children: ComponentChildren;
  /** Buttons, the default one marked `data-autofocus`. */
  footer: ComponentChildren;
  wide?: boolean;
  testId?: string;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function Dialog({ title, level, onClose, children, footer, wide, testId }: DialogProps): JSX.Element {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // With the layout, not after the paint: a key pressed right after the dialog shows reaches it, never the control behind.
  useLayoutEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const pop = pushLayer(() => closeRef.current());
    const target = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();
    return () => {
      pop();
      previous?.focus?.();
    };
  }, []);

  const trap = (event: TargetedKeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Tab' || !box.current) return;
    const items = Array.from(box.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      last.focus();
      event.preventDefault();
    } else if (!event.shiftKey && document.activeElement === last) {
      first.focus();
      event.preventDefault();
    }
  };
  const icon = level === 'warning' ? 'warning' : level === 'error' ? 'error' : level === 'question' || level === 'info' ? 'info' : null;

  return createPortal(
    <div class="scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={box} class={`dialog${wide ? ' dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
        data-testid={testId} onKeyDown={trap}
      >
        <div class="dialog__header">
          {icon ? <span class={`dialog__icon dialog__icon--${level === 'question' ? 'info' : level}`}><Icon name={icon} size="lg" /></span> : null}
          <h2 class="grow">{title}</h2>
          <button type="button" class="btn btn--ghost btn--icon" aria-label={t('kit.close')} title={t('kit.close')} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div class="dialog__body">{children}</div>
        <div class="dialog__footer">{footer}</div>
      </div>
    </div>,
    layerHost(),
  );
}
