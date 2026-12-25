// The side drawer: the details of the record read in the list, with
// previous / next / close. The page stays usable behind it.
import { createPortal, type ComponentChildren, type JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { IconButton } from './Button';
import { useT } from './context';
import { layerHost, pushLayer } from './layers';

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
  /** Opened over a dialog: the drawer stands in front of it. */
  front?: boolean;
  testId?: string;
}

export function Drawer(props: DrawerProps): JSX.Element {
  const t = useT();
  const closeRef = useRef(props.onClose);
  closeRef.current = props.onClose;
  useEffect(() => pushLayer(() => closeRef.current()), []);
  return createPortal(
    <aside class={`drawer${props.wide ? ' drawer--wide' : ''}${props.dock ? ' drawer--dock' : ''}${props.front ? ' drawer--front' : ''}`} role="complementary" aria-label={props.title} data-testid={props.testId ?? 'drawer'}>
      <header class="drawer__header">
        <div class="drawer__titles">
          {props.eyebrow ? <div class="drawer__eyebrow">{props.eyebrow}</div> : null}
          <div class="drawer__title">{props.title}</div>
        </div>
        {props.actions}
        {props.onPrevious ? (
          <IconButton icon="chevronUp" label={t('kit.previous')} disabled={props.previousDisabled} onClick={props.onPrevious} />
        ) : null}
        {props.onNext ? <IconButton icon="chevronDown" label={t('kit.next')} disabled={props.nextDisabled} onClick={props.onNext} /> : null}
        <IconButton icon="close" label={t('kit.close')} onClick={props.onClose} data-testid="drawer-close" />
      </header>
      <div class="drawer__body">{props.children}</div>
      {props.footer ? <footer class="drawer__footer">{props.footer}</footer> : null}
    </aside>,
    layerHost(),
  );
}
