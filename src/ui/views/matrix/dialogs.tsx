// The small dialogs of a matrix: the chooser of fixed columns (F-SMX-11, F-SMX-12:
// Available by family / Shown, in order; key columns stay), the notes of the
// view (R-SMX-13, R-SMX-93 as a panel of the view), and a one-value prompt
// (colour of a stage or of a family, stage of a type).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { isKeyColumn, layoutCodes, offeredColumns, resolveLayout, storedLayout } from '../../../domain/matrix/columns';
import type { MatrixOptions, MatrixSheet } from '../../../domain/matrix/options';
import { NOTES_MAX } from '../../../domain/matrix/view-state';
import { Button, IconButton } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { useT } from '../../kit/context';

export interface ChooserProps {
  options: MatrixOptions;
  sheet: MatrixSheet;
  layout: readonly string[];
  readOnly: boolean;
  onApply(layout: string[]): void;
  /** Makes the columns chosen the default of the sheet, for everyone (a change of the configuration). */
  onDefault(codes: string[]): void;
  onClose(): void;
}

export function ColumnChooser({ options, sheet, layout, readOnly, onApply, onDefault, onClose }: ChooserProps): JSX.Element {
  const t = useT();
  const [codes, setCodes] = useState(() => layoutCodes(resolveLayout(options, sheet, layout)));
  const offered = offeredColumns(options, sheet);
  const shown = codes.map((code) => offered.find((column) => column.code === code)).filter((column) => column !== undefined);
  const families = options.families.filter((family, index, all) => all.findIndex((other) => (other.caption ?? other.label) === (family.caption ?? family.label)) === index);
  const move = (code: string, by: number): void => {
    const at = codes.indexOf(code);
    const to = at + by;
    if (at < 0 || to < 0 || to >= codes.length) return;
    const next = [...codes];
    next.splice(at, 1);
    next.splice(to, 0, code);
    setCodes(next);
  };
  return (
    <Dialog
      title={t('matrix.columns.title')} onClose={onClose} wide testId="matrix-chooser"
      footer={<>
        <Button variant="ghost" onClick={() => setCodes(layoutCodes(resolveLayout(options, sheet, [])))} data-testid="chooser-reset">{t('matrix.columns.reset')}</Button>
        <Button variant="ghost" disabled={readOnly} onClick={() => onDefault(codes)} data-testid="chooser-default">{t('matrix.columns.asDefault')}</Button>
        <Button variant="ghost" onClick={onClose}>{t('kit.cancel')}</Button>
        <Button variant="primary" data-autofocus onClick={() => onApply(storedLayout(options, sheet, codes))} data-testid="chooser-apply">{t('kit.ok')}</Button>
      </>}
    >
      <div class="mx-chooser">
        <section aria-label={t('matrix.columns.available')}>
          <h3>{t('matrix.columns.available')}</h3>
          <div class="mx-chooser__list" data-testid="chooser-available">
            {families.map((family) => {
              const label = family.caption ?? family.label;
              const rest = offered.filter((column) => !codes.includes(column.code) && ((options.families.find((other) => other.key === column.family)?.caption ?? options.families.find((other) => other.key === column.family)?.label) === label));
              if (rest.length === 0) return null;
              return (
                <div key={label}>
                  <div class="mx-chooser__family" style={{ borderColor: family.color ?? options.defaultColor }}>{label}</div>
                  {rest.map((column) => (
                    <button key={column.code} type="button" class="mx-chooser__item" data-code={column.code} title={t('matrix.columns.add')} onClick={() => setCodes([...codes, column.code])}>{column.header}</button>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
        <section aria-label={t('matrix.columns.shown')}>
          <h3>{t('matrix.columns.shown')}</h3>
          <div class="mx-chooser__list" data-testid="chooser-shown">
            {shown.map((column) => {
              const key = isKeyColumn(sheet, column.code);
              return (
                <div key={column.code} class="mx-chooser__row" data-code={column.code}>
                  <span class="mx-chooser__name" title={key ? t('matrix.columns.key') : undefined}>{column.header}{key ? ' *' : ''}</span>
                  <IconButton size="sm" icon="arrowUp" label={t('matrix.columns.up')} onClick={() => move(column.code, -1)} />
                  <IconButton size="sm" icon="arrowDown" label={t('matrix.columns.down')} onClick={() => move(column.code, 1)} />
                  <IconButton size="sm" icon="trash" label={t('matrix.columns.remove')} disabled={key ? t('matrix.columns.key') : false} onClick={() => setCodes(codes.filter((code) => code !== column.code))} />
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </Dialog>
  );
}

export function NotesDialog({ notes, onSave, onClose }: { notes: string; onSave(notes: string): void; onClose(): void }): JSX.Element {
  const t = useT();
  const [text, setText] = useState(notes);
  return (
    <Dialog
      title={t('matrix.notes.title')} onClose={onClose} testId="matrix-notes"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('kit.cancel')}</Button>
        <Button variant="primary" onClick={() => onSave(text)} data-testid="notes-save">{t('kit.ok')}</Button>
      </>}
    >
      <p class="mx-help">{t('matrix.notes.help')}</p>
      <textarea class="input mx-notes" rows={10} maxLength={NOTES_MAX} value={text} data-autofocus aria-label={t('matrix.notes')} onInput={(event) => setText(event.currentTarget.value)} />
    </Dialog>
  );
}

export interface PromptProps {
  title: string;
  help?: string;
  value: string;
  /** With choices the prompt is a list; else a text (a colour). */
  choices?: readonly { value: string; label: string }[];
  /** Returns the refusal to show, or nothing when the value is taken. */
  onSave(value: string): string | void;
  onClose(): void;
}

export function ValuePrompt({ title, help, value, choices, onSave, onClose }: PromptProps): JSX.Element {
  const t = useT();
  const [text, setText] = useState(value);
  const [problem, setProblem] = useState('');
  const save = (): void => {
    const refused = onSave(text);
    if (refused) setProblem(refused);
    else onClose();
  };
  return (
    <Dialog
      title={title} onClose={onClose} testId="matrix-prompt"
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t('kit.cancel')}</Button>
        <Button variant="primary" onClick={save} data-testid="prompt-save">{t('kit.ok')}</Button>
      </>}
    >
      {help ? <p class="mx-help">{help}</p> : null}
      {choices
        ? <select class="input" value={text} data-autofocus aria-label={title} onChange={(event) => setText(event.currentTarget.value)}>
          {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
        : <input class="input" value={text} data-autofocus aria-label={title} aria-invalid={problem !== ''} onInput={(event) => setText(event.currentTarget.value)} onKeyDown={(event) => (event.key === 'Enter' ? save() : undefined)} />}
      {problem ? <p class="mx-problem" role="alert">{problem}</p> : null}
    </Dialog>
  );
}
