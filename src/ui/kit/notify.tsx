// The three channels of messages (R-APP-39, R-APP-69): a discreet note for a
// gesture that succeeded, a dialog for a short message or question, a
// copyable report window for a long text. A business refusal is shown as a
// warning, never as an error of the application.
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from './Button';
import { useT } from './context';
import { Dialog } from './Dialog';
import { messageChannel, noteRoom, notesAtBottom, noteText, queueNote } from './notify-rules';
import type { Notifications } from '../../application/ports/notifications';

export type Level = 'info' | 'warning' | 'error';
export type Answer = 'yes' | 'no' | 'cancel';

export interface NoteOptions {
  level?: Level;
  /** A way back offered with the note ("Undo"). */
  action?: { label: string; run(): void };
  /** Milliseconds on screen; 5 s by default, 8 s with an action. */
  duration?: number;
  /** A note replaces the note of its group still shown (notify-rules.queueNote): one line for a flow of gestures. */
  group?: string;
}

export interface QuestionOptions {
  title?: string;
  level?: Level;
  yes?: string;
  no?: string;
  /** Adds a third answer that leaves everything as it is (Yes / No / Cancel). */
  cancel?: boolean | string;
  /**
   * The default button. "No" unless asked otherwise (R-APP-39); a destructive
   * question never has "Yes" as its default.
   */
  default?: Answer;
  destructive?: boolean;
}

interface NoteItem { id: number; text: string; level: Level; action?: NoteOptions['action']; group?: string }
interface DialogItem {
  id: number;
  kind: 'message' | 'question' | 'report';
  title?: string;
  text: string;
  level: Level;
  options: QuestionOptions;
  resolve(answer: Answer): void;
}

/** The notifier of the interface; it is also the notifications port the use cases speak through. */
export interface Notifier extends Notifications {
  /** Channel 1: one line at the bottom of the window, gone by itself. */
  note(text: string, options?: NoteOptions): void;
  /** Channel 2 or 3 by length: a message with one way out. */
  inform(text: string, options?: { title?: string; level?: Level }): Promise<void>;
  /** A question; resolves `true` only for Yes. The default answer is No. */
  confirm(text: string, options?: QuestionOptions): Promise<boolean>;
  /** A question with Yes / No / Cancel. */
  ask(text: string, options?: QuestionOptions): Promise<Answer>;
  /** Channel 3: a long text, locked, scrollable, with "Copy text". */
  report(title: string, text: string, options?: { level?: Level }): Promise<void>;
  /** How the notes behave for this user: how long they stay, where, and whether a success is said at all. */
  configure(behaviour: Partial<NoteBehaviour>): void;
  behaviour(): NoteBehaviour;
  subscribe(listener: () => void): () => void;
  notes(): readonly NoteItem[];
  dialog(): DialogItem | undefined;
  dismissNote(id: number): void;
  answer(id: number, answer: Answer): void;
}

/** A preference of the user: the notifier only applies it. */
export interface NoteBehaviour {
  /** Milliseconds a note stays; a note that offers an action stays that much longer by half. */
  duration: number;
  position: 'bottom' | 'bottom-start' | 'bottom-end' | 'top';
  /** False: a note that only confirms a success is not shown; warnings and notes with an action still are. */
  success: boolean;
}

export const DEFAULT_NOTE_BEHAVIOUR: NoteBehaviour = { duration: 5000, position: 'bottom', success: true };

export function createNotifier(): Notifier {
  let sequence = 0;
  let behaviour: NoteBehaviour = DEFAULT_NOTE_BEHAVIOUR;
  let noteItems: NoteItem[] = [];
  let dialogs: DialogItem[] = [];
  const listeners = new Set<() => void>();
  const emit = (): void => listeners.forEach((listener) => listener());
  const open = (item: Omit<DialogItem, 'id' | 'resolve'>): Promise<Answer> =>
    new Promise((resolve) => {
      dialogs = [...dialogs, { ...item, id: ++sequence, resolve }];
      emit();
    });

  const notifier: Notifier = {
    configure(change) {
      behaviour = { ...behaviour, ...change };
      emit();
    },
    behaviour: () => behaviour,
    note(text, options = {}) {
      if (!behaviour.success && (options.level ?? 'info') === 'info' && !options.action) return;
      const id = ++sequence;
      // One note at a time for the same text, and for the same group: repeating a gesture does not pile them up.
      noteItems = queueNote(noteItems, { id, text: noteText(text), level: options.level ?? 'info', action: options.action, group: options.group });
      emit();
      setTimeout(() => notifier.dismissNote(id), options.duration ?? Math.round(behaviour.duration * (options.action ? 1.6 : 1)));
    },
    async inform(text, options = {}) {
      const kind = messageChannel('message', text) === 'report' ? 'report' : 'message';
      await open({ kind, text, title: options.title, level: options.level ?? 'info', options: {} });
    },
    async confirm(text, options = {}) {
      return (await notifier.ask(text, options)) === 'yes';
    },
    ask(text, options = {}) {
      return open({ kind: 'question', text, title: options.title, level: options.level ?? 'info', options });
    },
    async report(title, text, options = {}) {
      await open({ kind: 'report', title, text, level: options.level ?? 'info', options: {} });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notes: () => noteItems,
    dialog: () => dialogs[0],
    dismissNote(id) {
      if (!noteItems.some((note) => note.id === id)) return;
      noteItems = noteItems.filter((note) => note.id !== id);
      emit();
    },
    answer(id, answer) {
      const item = dialogs.find((dialog) => dialog.id === id);
      if (!item) return;
      dialogs = dialogs.filter((dialog) => dialog.id !== id);
      item.resolve(answer);
      emit();
    },
  };
  return notifier;
}

function ReportText({ text }: { text: string }): JSX.Element {
  return <textarea class="report" readOnly value={text} data-testid="report-text" />;
}

/** Draws the notes and the dialog in front; mounted once by the shell. */
export function NotifierHost({ notifier }: { notifier: Notifier }): JSX.Element {
  const t = useT();
  const [, setTick] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => notifier.subscribe(() => setTick((n) => n + 1)), [notifier]);
  const dialog = notifier.dialog();
  const shownId = useRef(0);
  if (dialog && dialog.id !== shownId.current) {
    shownId.current = dialog.id;
    if (copied) setCopied(false);
  }

  let modal: JSX.Element | null = null;
  if (dialog) {
    const answer = (value: Answer) => (): void => notifier.answer(dialog.id, value);
    const levelTitle = dialog.level === 'warning' ? t('kit.warning') : dialog.level === 'error' ? t('kit.error') : t('kit.info');
    if (dialog.kind === 'question') {
      const options = dialog.options;
      // The default never falls on the destructive answer.
      const preferred = options.default ?? 'no';
      const byDefault: Answer = options.destructive && preferred === 'yes' ? 'no' : preferred;
      const long = messageChannel('question', dialog.text) === 'report';
      const cancelLabel = typeof options.cancel === 'string' ? options.cancel : t('kit.cancel');
      modal = (
        <Dialog
          front title={dialog.title ?? t('kit.question')} level={dialog.level === 'info' ? 'question' : dialog.level} wide={long}
          onClose={answer(options.cancel ? 'cancel' : 'no')} testId="dialog-question"
          footer={(
            <>
              {options.cancel ? (
                <>
                  <button type="button" class="btn btn--ghost" data-answer="cancel" data-autofocus={byDefault === 'cancel' ? '' : undefined} onClick={answer('cancel')}>
                    {cancelLabel}
                  </button>
                  <span class="dialog__spacer" />
                </>
              ) : null}
              <button
                type="button" class={`btn${byDefault === 'no' ? ' btn--primary' : ''}`} data-answer="no"
                data-autofocus={byDefault === 'no' ? '' : undefined} onClick={answer('no')}
              >
                {options.no ?? t('kit.no')}
              </button>
              <button
                type="button" data-answer="yes" data-autofocus={byDefault === 'yes' ? '' : undefined} onClick={answer('yes')}
                class={`btn${byDefault === 'yes' ? ' btn--primary' : ''}${options.destructive ? ' btn--danger' : ''}`}
              >
                {options.yes ?? t('kit.yes')}
              </button>
            </>
          )}
        >
          {long ? <ReportText text={dialog.text} /> : dialog.text}
        </Dialog>
      );
    } else {
      const isReport = dialog.kind === 'report';
      modal = (
        <Dialog
          front title={dialog.title ?? levelTitle} level={dialog.level} wide={isReport} onClose={answer('yes')}
          testId={isReport ? 'dialog-report' : 'dialog-message'}
          footer={(
            <>
              {isReport ? (
                <Button
                  icon="copy"
                  onClick={() => {
                    void copyText(dialog.text).then(() => setCopied(true));
                  }}
                >
                  {copied ? t('kit.copied') : t('kit.copyText')}
                </Button>
              ) : null}
              <button type="button" class="btn btn--primary" data-autofocus="" data-answer="ok" onClick={answer('yes')}>{t('kit.ok')}</button>
            </>
          )}
        >
          {isReport ? <ReportText text={dialog.text} /> : dialog.text}
        </Dialog>
      );
    }
  }

  // The page leaves room for the notes shown at the bottom: none covers the last row of a view.
  const toasts = useRef<HTMLDivElement>(null);
  const shown = notifier.notes().length;
  const position = notifier.behaviour().position;
  useLayoutEffect(() => {
    const root = document.documentElement;
    // Measured again whenever the notes or the window change size: a note that wraps in a narrower window is taller.
    const measure = (): void => {
      const box = toasts.current;
      const height = shown > 0 && box && notesAtBottom(window.innerHeight, box.getBoundingClientRect().bottom) ? box.offsetHeight : 0;
      const room = `${noteRoom(position, height)}px`;
      if (root.style.getPropertyValue('--note-room') !== room) root.style.setProperty('--note-room', room);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' && toasts.current ? new ResizeObserver(measure) : null;
    if (toasts.current) observer?.observe(toasts.current);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--note-room');
    };
  }, [shown, position, notifier.notes().map((note) => note.id).join(',')]);

  return (
    <>
      <div ref={toasts} class={`toasts toasts--${position}`} role="status" aria-live="polite" data-position={position}>
        {notifier.notes().map((note) => (
          <div key={note.id} class={`toast${note.level !== 'info' ? ' toast--warning' : ''}`} data-testid="toast">
            <span class="toast__text">{note.text}</span>
            {note.action ? (
              <button
                type="button" class="toast__action"
                onClick={() => {
                  note.action!.run();
                  notifier.dismissNote(note.id);
                }}
              >
                {note.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
      {modal}
    </>
  );
}

/** Copies a text to the clipboard; falls back to a hidden selection where the clipboard API is refused (file://). */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}
