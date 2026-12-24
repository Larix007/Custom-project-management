// What a screen shows when it has nothing to show: a sentence and what to do next.
import type { ComponentChildren, JSX } from 'preact';
import { Icon, type IconName } from './icons';

export interface EmptyStateProps {
  title: string;
  text?: string;
  icon?: IconName;
  /** Buttons that create or load something, right where the user reads. */
  children?: ComponentChildren;
}

export function EmptyState({ title, text, icon = 'list', children }: EmptyStateProps): JSX.Element {
  return (
    <div class="empty">
      <div class="empty__icon"><Icon name={icon} size="lg" /></div>
      <div class="empty__title">{title}</div>
      {text ? <div class="empty__text">{text}</div> : null}
      {children ? <div class="empty__actions">{children}</div> : null}
    </div>
  );
}
