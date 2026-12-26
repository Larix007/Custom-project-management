// Modal dialog (R-APP-68): one default button, on the confirmation and never
// on a destructive answer; Cancel = Escape = the cross and changes nothing;
// the focus stays inside and goes back where it was. A dialog opened over
// another one stands in front of it (a question asked from a dialog), and
// Escape closes it even when the focus was left behind it.
import { createPortal, type ComponentChildren, type JSX, type TargetedKeyboardEvent } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useT } from './context';
import { focusOrigin, giveFocusBack } from './focus-return';
import { Icon } from './icons';
import { focusReturns, layerRank, scrimZIndex } from './layer-rules';
import { layerHost, pushLayer } from './layers';
import type { Level } from './notify';

export interface DialogProps {
  title: string;
  level?: Level | 'question';
  onClose(): void;
  children: ComponentChildren;
  /** Buttons, the default one marked `data-autofocus`. */
  footer: ComponentChildren;
  /** Wide: a list or a table; 'full': a table of many columns, as wide as the window allows. */
  wide?: boolean | 'full';
  testId?: string;
  /** A dialog that waits for an answer (the notifier's): in front of the ordinary dialogs, whenever they are drawn. */
  front?: boolean;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function Dialog({ title, level, onClose, children, footer, wide, testId, front }: DialogProps): JSX.Element {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const [depth, setDepth] = useState(0);
  // Read before the dialog is drawn: the control it was opened from.
  const [origin] = useState(focusOrigin);

  // With the layout, not after the paint: a key pressed right after the dialog shows reaches it, never the control behind.
  useLayoutEffect(() => {
    const pop = pushLayer(() => closeRef.current(), { modal: true, front, element: () => box.current });
    const mine = pop.rank;
    setDepth(pop.depth);
    // The default button is the one marked, or the button around the mark (a caption marked inside its button);
    // a default that cannot take the focus (disabled) leaves it to the first control of the dialog.
    const first = (): HTMLElement | null | undefined => {
      const marked = box.current?.querySelector<HTMLElement>('[data-autofocus]')?.closest<HTMLElement>(FOCUSABLE);
      const usable = marked && !(marked as HTMLButtonElement).disabled && box.current?.contains(marked) ? marked : null;
      return usable ?? box.current?.querySelector<HTMLElement>(`:is(${FOCUSABLE}):not(:disabled)`);
    };
    // Drawn under a question that waits: the focus stays with the question.
    if (pop.isFront()) first()?.focus();
    // The focus never stays behind the dialog in front: it comes back in, unless it went to a list the dialog opened.
    const onFocusIn = (event: FocusEvent): void => {
      const target = event.target as Element | null;
      const scrim = box.current?.parentElement;
      if (!target || !scrim) return;
      // Another dialog in front keeps the focus; a list this dialog opened (a select, a menu) too.
      const other = target.closest<HTMLElement>('.scrim[data-rank]');
      const behind = other !== null && Number(other.dataset.rank) < mine;
      const floating = !behind && target.closest('#layers') !== null;
      if (focusReturns({ isTopModal: pop.isFront(), targetInDialog: scrim.contains(target), targetInFloatingLayer: floating })) first()?.focus();
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      pop();
      giveFocusBack(origin, box.current);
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
    <div
      class="scrim" style={{ zIndex: scrimZIndex(depth, front) }} data-depth={depth} data-rank={layerRank({ front: front === true, depth })}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={box} class={`dialog${wide === 'full' ? ' dialog--full' : wide ? ' dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}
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
