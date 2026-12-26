// F-SCH-35: step 1 of the batch creation - EVERY living line of the sheet
// (not only those of the project shown), a filter on the root record (the
// Tracker: the Project filter, "<All Projects>") and a Search box that reads
// the line and the records of its columns ("Project, Part Number or
// description"). Tick all / untick all act on the lines shown; a line ticked
// stays ticked when a filter hides it.
import type { JSX } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { filterBatchLines, type BatchLine } from '../../../application/matrix/batch';
import { Button } from '../../kit/Button';
import { useApp } from '../../shell/app-context';

export interface BatchLinesProps {
  lines: readonly BatchLine[];
  ticked: readonly string[];
  /** The root the filter starts on ('' = all). */
  rootId: string;
  onRoot(rootId: string): void;
  /** How the pack names the root record of a line ("Project"); '' when the lines are the roots themselves. */
  rootWord: string;
  onChange(ticked: string[]): void;
}

export function BatchLines({ lines, ticked, rootId, onRoot, rootWord, onChange }: BatchLinesProps): JSX.Element {
  const { t } = useApp();
  const [search, setSearch] = useState('');
  const roots = useMemo(() => {
    const seen = new Map<string, string>();
    for (const line of lines) if (line.rootLabel !== '' && !seen.has(line.rootId)) seen.set(line.rootId, line.rootLabel);
    return [...seen];
  }, [lines]);
  const shown = useMemo(() => filterBatchLines(lines, rootId, search), [lines, rootId, search]);
  const shownIds = new Set(shown.map((line) => line.id));
  const set = new Set(ticked);
  const toggle = (id: string, on: boolean): void => onChange(on ? [...ticked, id] : ticked.filter((other) => other !== id));
  return (
    <section data-testid="batch-step-1">
      <h3>{t('matrix.batch.lines', { count: ticked.length })}</h3>
      <div class="mx-batch__filters">
        {roots.length > 1 ? (
          <label>{rootWord}{' '}
            <select class="input" value={rootId} onChange={(event) => onRoot(event.currentTarget.value)} data-testid="batch-root">
              <option value="">{t('matrix.batch.allRoots')}</option>
              {roots.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        ) : null}
        <input
          class="input" type="search" value={search} placeholder={t('matrix.batch.search')} title={t('matrix.batch.searchHelp')} aria-label={t('matrix.batch.search')} data-testid="batch-search"
          onInput={(event) => setSearch(event.currentTarget.value)}
          // Esc in a Search that holds a text empties it; the window stays (Frm_BatchWizard.ClearFocusedSearch).
          onKeyDown={(event) => { if (event.key === 'Escape' && search !== '') { event.stopPropagation(); setSearch(''); } }}
        />
        <Button size="sm" variant="ghost" disabled={shown.every((line) => set.has(line.id))} onClick={() => onChange([...ticked, ...shown.filter((line) => !set.has(line.id)).map((line) => line.id)])} data-testid="batch-tick-all">{t('matrix.batch.tickShown')}</Button>
        <Button size="sm" variant="ghost" disabled={!shown.some((line) => set.has(line.id))} onClick={() => onChange(ticked.filter((id) => !shownIds.has(id)))} data-testid="batch-untick-all">{t('matrix.batch.untickShown')}</Button>
      </div>
      <div class="mx-chooser__list" data-testid="batch-lines">
        {shown.length === 0 ? <p class="muted" data-testid="batch-no-line">{search.trim() === '' ? t('matrix.batch.sum.noLine') : t('matrix.batch.noMatch', { search: search.trim() })}</p> : null}
        {shown.map((line) => (
          <label key={line.id} class="mx-batch__type">
            <input type="checkbox" checked={set.has(line.id)} data-line={line.id} onChange={(event) => toggle(line.id, event.currentTarget.checked)} />
            {' '}{line.label}
          </label>
        ))}
      </div>
    </section>
  );
}
