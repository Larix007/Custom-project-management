// Buttons. A disabled button stays focusable and says why it is disabled:
// the reason is its tooltip (architecture § 4, principle 8).
import type { ComponentChildren, JSX, TargetedKeyboardEvent, TargetedMouseEvent } from 'preact';
import { Icon, type IconName } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  children?: ComponentChildren;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  icon?: IconName;
  /** `true`, or the reason shown as the tooltip of the greyed button. */
  disabled?: boolean | string;
  title?: string;
  type?: 'button' | 'submit';
  pressed?: boolean;
  onClick?: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLButtonElement>) => void;
  class?: string;
  'aria-label'?: string;
  'aria-haspopup'?: 'menu' | 'listbox' | 'dialog';
  'aria-expanded'?: boolean;
  'data-testid'?: string;
  buttonRef?: (element: HTMLButtonElement | null) => void;
}

export function Button(props: ButtonProps): JSX.Element {
  const {
    children, variant = 'secondary', size = 'md', icon, disabled = false, title, type = 'button', pressed, onClick, buttonRef,
    class: extra, ...rest
  } = props;
  const isDisabled = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const classes = [
    'btn', variant !== 'secondary' ? `btn--${variant}` : '', size === 'sm' ? 'btn--sm' : '',
    children === undefined || children === null ? 'btn--icon' : '', extra ?? '',
  ].filter(Boolean).join(' ');
  return (
    <button
      {...rest}
      ref={buttonRef}
      type={type}
      class={classes}
      title={reason ?? title}
      aria-disabled={isDisabled ? 'true' : undefined}
      aria-pressed={pressed === undefined ? undefined : pressed ? 'true' : 'false'}
      onClick={(event) => {
        if (isDisabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} /> : null}
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'icon' | 'aria-label'> {
  icon: IconName;
  /** Required: an icon alone never names the action. */
  label: string;
}

export function IconButton({ icon, label, variant = 'ghost', title, ...rest }: IconButtonProps): JSX.Element {
  return <Button {...rest} variant={variant} icon={icon} aria-label={label} title={title ?? label} />;
}
