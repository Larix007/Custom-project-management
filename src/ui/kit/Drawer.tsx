// The side drawer: the details of the record read in the list, with
// previous / next / close. The page stays usable behind it. Opened from a
// dialog it stands in front of it, as a dialog would. The focus comes in with
// it and goes back to the control that opened it (F-APP-39).
import { createPortal, type ComponentChildren, type JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { IconButton } from './Button';
import { useT } from './context';
import { useDrawerFocus } from './focus-return';
import { scrimZIndex } from './layer-rules';
import { layerHost, openDialogs, pushLayer } from './layers';

export interface DrawerProps {
  title: string;
  /** Small text above the title (the kind of record). */
  eyebrow?: string;
  onClose(): void;
  /** Absent: the button is not shown; `disabled`: shown greyed (first or last record). */
  onPrevious?: () => void;
  onNext?: () => void;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  children: ComponentChildren;
  footer?: ComponentChildren;
  /** Extra buttons in the header, before previous / next. */
  actions?: ComponentChildren;
  wide?: boolean;
  /**
   * Docked: on a window wide enough the page narrows beside the drawer instead of going under it
   * (its tabs and its last columns stay in reach while the drawer is read).
   */
  dock?: boolean;
  /** In front of everything, the lists of the dialogs included (the help). A drawer opened from a dialog stands in front of it without this. */
  front?: boolean;
  testId?: string;
}

export function Drawer(props: DrawerProps): JSX.Element {
  const t = useT();
  const closeRef = useRef(props.onClose);
  closeRef.current = props.onClose;
  const element = useRef<HTMLElement | null>(null);
  const focus = useDrawerFocus(props.dock === true);
  // Asked from a dialog (the form of a new type, from the batch creation): one more dialog in the pile, in front of the one it was asked from.
  const [over] = useState(() => !props.front && !props.dock && openDialogs() > 0);
  const [depth, setDepth] = useState(over ? openDialogs() : 0);
  // With the layout, not after the paint: Escape pressed as soon as the drawer shows closes it.
  useLayoutEffect(() => {
    const pop = pushLayer(() => closeRef.current(), over ? { modal: true, element: () => element.current } : {});
    if (over) setDepth(pop.depth);
    return pop;
  }, []);
  return createPortal(
    <aside
      ref={(node) => { element.current = node; focus(node); }} tabIndex={-1} style={over ? { zIndex: scrimZIndex(depth) } : undefined}
      class={`drawer${props.wide ? ' drawer--wide' : ''}${props.dock ? ' drawer--dock' : ''}${props.front ? ' drawer--front' : ''}`} role="complementary" aria-label={props.title} data-testid={props.testId ?? 'drawer'}
    >
      <header class="drawer__header">
        <div class="drawer__titles">
          {props.eyebrow ? <div class="drawer__eyebrow">{props.eyebrow}</div> : null}
          <div class="drawer__title">{props.title}</div>
        </div>
        {props.actions}
        {props.onPrevious ? (
          <IconButton icon="chevronUp" label={t('kit.previous')} disabled={props.previousDisabled} onClick={props.onPrevious} data-drawer-control="previous" />
        ) : null}
        {props.onNext ? <IconButton icon="chevronDown" label={t('kit.next')} disabled={props.nextDisabled} onClick={props.onNext} data-drawer-control="next" /> : null}
        <IconButton icon="close" label={t('kit.close')} onClick={props.onClose} data-testid="drawer-close" />
      </header>
      <div class="drawer__body">{props.children}</div>
      {props.footer ? <footer class="drawer__footer">{props.footer}</footer> : null}
    </aside>,
    layerHost(),
  );
}
