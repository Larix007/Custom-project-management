// The small windows of a pivot view: the reason of a change in closed months
// (R-BUD-25: one reason for the whole gesture) and the list of what a cell
// adds up (R-BUD-46: each line opens its source record).
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { CellLine, CellList } from '../../../application/budget/pivot-cell';
import { formatCents } from '../../../domain/util/money';
import { Button } from '../../kit/Button';
import { Dialog } from '../../kit/Dialog';
import { DataGrid, type GridColumn } from '../../kit/grid';
import { useApp } from '../../shell/app-context';

type ListRow = CellLine & { index: number };

export function ReasonDialog({ prompt, onAnswer }: { prompt: string; onAnswer(reason: string | null): void }): JSX.Element {
  const app = useApp();
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState('');
  const save = (): void => (reason.trim() === '' ? setProblem(app.t('budget.pivot.reason.required')) : onAnswer(reason.trim()));
  return (
    <Dialog
      title={app.t('budget.correction.title')} onClose={() => onAnswer(null)} testId="pivot-reason"
      footer={<>
        <Button onClick={() => onAnswer(null)}>{app.t('kit.cancel')}</Button>
        <Button variant="primary" onClick={save}><span data-testid="pivot-reason-save">{app.t('budget.correction.save')}</span></Button>
      </>}
    >
      <p style={{ whiteSpace: 'pre-wrap' }}>{prompt}</p>
      <label class="field__label" style={{ display: 'block' }}>{app.t('budget.correction.reason')}{' '}
        <input
          class="input" value={reason} data-autofocus data-testid="pivot-reason-text"
          onInput={(event) => { setReason((event.target as HTMLInputElement).value); setProblem(''); }}
          onKeyDown={(event) => { if (event.key === 'Enter') save(); }}
        />
      </label>
      {problem !== '' ? <p role="alert" class="pivot-problem">{problem}</p> : null}
    </Dialog>
  );
}

/**
 * `onDetails` makes the list read-only (R-BUD-92): its button shows the details of the line instead of opening a record.
 * `onOwned` opens the line of an adjustment in the window of the feature that owns it (R-BUD-46); it answers false when nothing opened.
 */
export function CellListDialog({ list, title, onOpen, onOwned, onDetails, onClose }: {
  list: CellList; title: string; onOpen(target: { entity: string; id: string }): void; onOwned?: (line: CellLine) => boolean; onDetails?: (entry: string) => void; onClose(): void;
}): JSX.Element {
  const app = useApp();
  const formats = app.formats();
  const [selected, setSelected] = useState(list.lines.length > 0 ? 0 : -1);
  const line = list.lines[selected];
  const openLine = (held: CellLine | undefined): void => {
    if (!held) return void app.notifier.note(app.t(onDetails ? 'budget.pivot.entries.selectOne' : 'budget.pivot.list.selectOne'), { level: 'warning' });
    if (onDetails) return onDetails(held.entry);
    if (held.owned && onOwned?.(held)) return;
    if (!held.open) return void app.notifier.note(app.t('budget.pivot.list.noRecord'), { level: 'warning' });
    onOpen(held.open);
  };
  const open = (): void => openLine(line);
  const rows: ListRow[] = list.lines.map((held, index) => ({ ...held, index }));
  // The columns the list names: the dimensions of a line, its month, its amount, and a note when the list carries one.
  const dimensions = Math.max(0, ...list.lines.map((held) => held.values.length));
  const columns: GridColumn<ListRow>[] = list.columns.map((name, at): GridColumn<ListRow> => {
    if (at < dimensions) return { id: `d${at}`, title: name, kind: 'text', width: 180, value: (row) => row.values[at] ?? '' };
    if (at === dimensions) return { id: 'month', title: name, kind: 'text', width: 110, value: (row) => row.month };
    if (at === dimensions + 1) return { id: 'amount', title: name, kind: 'money', width: 130, value: (row) => row.amount, text: (row) => formatCents(row.amount, { group: formats.group, decimal: formats.decimal }) };
    return { id: `n${at}`, title: name, kind: 'text', width: 220, value: (row) => row.note ?? '' };
  });
  return (
    <Dialog
      title={title} onClose={onClose} wide testId="pivot-list"
      footer={<>
        <Button onClick={onClose}>{app.t('kit.close')}</Button>
        <Button variant="primary" onClick={open} disabled={list.lines.length === 0 ? app.t('budget.pivot.list.empty') : false}><span data-testid="pivot-list-open">{app.t(onDetails ? 'budget.pivot.entries.details' : 'budget.pivot.list.open')}</span></Button>
      </>}
    >
      <p class="muted" data-testid="pivot-list-context">{list.context}</p>
      {list.lines.length === 0 ? <p data-testid="pivot-list-empty">{app.t('budget.pivot.list.empty')}</p> : (
        // What a cell adds up is a table like another (principle B): the active row is the line "Open" shows; a double click opens it.
        <DataGrid<ListRow>
          testId="pivot-list-lines" label={title} columns={columns} rows={rows} rowId={(row) => String(row.index)} selectable={false}
          embedded stateKey="budget.pivot.list" features={{ fill: false }} activeRowId={selected >= 0 ? String(selected) : undefined}
          rowAttributes={(row) => ({ 'data-testid': 'pivot-list-line', 'data-owned': row.owned ? 'true' : undefined })}
          onActiveCellChange={(rowId) => { if (rowId !== null) setSelected(Number(rowId)); }} onOpenRow={openLine}
        />
      )}
    </Dialog>
  );
}
