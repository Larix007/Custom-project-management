// The notifications port: how a use case speaks to the user without knowing
// the interface. The kit's notifier implements it (toasts and dialogs).

export type NotificationLevel = 'info' | 'warning' | 'error';

export interface Notifications {
  /** One line, gone by itself. */
  note(text: string, options?: { level?: NotificationLevel }): void;
  /** A message with one way out. */
  inform(text: string, options?: { title?: string; level?: NotificationLevel }): Promise<void>;
  /** A question; resolves `true` only for Yes. */
  confirm(text: string, options?: { title?: string; destructive?: boolean; yes?: string; no?: string }): Promise<boolean>;
}
