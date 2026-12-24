// Find in the grid (Ctrl+F): a bar over the cells; Enter goes to the next
// cell that holds the text, Shift+Enter to the previous one. A large table is
// searched in slices, so that typing stays fluid.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../Button';
import { focusOnMount } from '../inputs';
import { findInRows, findMatcher, matchIndex, nextMatch } from './find';
import { displayText } from './ops';
import type { GridRuntime } from './runtime';
import { selectCell, type Cell } from './selection';

/** Rows searched in one slice, and the number of matches kept: beyond, the count reads "10000+". */
const SLICE_ROWS = 400;
const MAX_MATCHES = 10000;
const TYPING_PAUSE = 140;

export interface GridFindProps<R> {
  rt: GridRuntime<R>;
  /** The latest runtime: the search outlives the render it started in. */
  latest(): GridRuntime<R>;
  onClose(): void;
}

export function GridFind<R>({ rt, latest, onClose }: GridFindProps<R>): JSX.Element {
  const { t } = rt;
  const [query, setQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeCell, setWholeCell] = useState(false);
  const [found, setFound] = useState<{ matches: Cell[]; done: boolean; capped: boolean }>({ matches: [], done: true, capped: false });
  const moved = useRef(false);
  const display = rt.model.display;
  const columns = rt.model.columns;

  useEffect(() => {
    const matcher = findMatcher({ query, matchCase, wholeCell });
    moved.current = false;
    if (!matcher) {
      setFound({ matches: [], done: true, capped: false });
      return;
    }
    const matches: Cell[] = [];
    let row = 0;
    let timer = 0;
    const step = (): void => {
      const now = latest();
      const rows = now.model.bounds.rows;
      const end = Math.min(rows, row + SLICE_ROWS);
      for (const cell of findInRows((r, c) => displayText(now, r, c), now.model.bounds.cols, row, end, matcher)) {
        if (matches.length < MAX_MATCHES) matches.push(cell);
      }
      row = end;
      const capped = matches.length >= MAX_MATCHES;
      const done = row >= rows || capped;
      setFound({ matches: matches.slice(), done, capped });
      // The first match is shown as soon as it is known.
      if (!moved.current && matches.length > 0) {
        moved.current = true;
        now.setSelection(selectCell(matches[0]!));
      }
      if (!done) timer = window.setTimeout(step, 0);
    };
    timer = window.setTimeout(step, TYPING_PAUSE);
    return () => window.clearTimeout(timer);
  }, [query, matchCase, wholeCell, display, columns]);

  const go = (backwards: boolean): void => {
    const index = nextMatch(found.matches, rt.hasSelection ? rt.selection.anchor : null, backwards);
    if (index >= 0) rt.setSelection(selectCell(found.matches[index]!));
  };
  const position = matchIndex(found.matches, rt.hasSelection ? rt.selection.anchor : null);
  const count = `${found.matches.length}${found.capped ? '+' : ''}`;
  const status = query.length === 0 ? '' : !found.done && found.matches.length === 0 ? t('grid.find.searching')
    : found.matches.length === 0 ? t('grid.find.none') : position >= 0 ? t('grid.find.position', { index: position + 1, count }) : t('grid.find.count', { count });

  return (
    <div class="grid__find" role="search" data-grid-ignore="" data-testid="grid-find">
      <input
        ref={focusOnMount} type="search" class="input" value={query} placeholder={t('grid.find.placeholder')} aria-label={t('grid.find.placeholder')}
        autocomplete="off" spellcheck={false} data-escape-local="" data-testid="grid-find-input"
        onInput={(event) => setQuery(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            go(event.shiftKey);
            event.preventDefault();
          } else if (event.key === 'Escape') {
            onClose();
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      />
      <span class="grid__find-status" aria-live="polite" data-testid="grid-find-status">{status}</span>
      <Button size="sm" variant="ghost" icon="chevronUp" title={t('grid.find.previous')} aria-label={t('grid.find.previous')} onClick={() => go(true)} />
      <Button size="sm" variant="ghost" icon="chevronDown" title={t('grid.find.next')} aria-label={t('grid.find.next')} onClick={() => go(false)} />
      <Button size="sm" variant="ghost" pressed={matchCase} title={t('grid.find.matchCase')} aria-label={t('grid.find.matchCase')} onClick={() => setMatchCase(!matchCase)}>Aa</Button>
      <Button size="sm" variant="ghost" pressed={wholeCell} title={t('grid.find.wholeCell')} aria-label={t('grid.find.wholeCell')} onClick={() => setWholeCell(!wholeCell)}>[ab]</Button>
      <Button size="sm" variant="ghost" icon="close" title={t('kit.close')} aria-label={t('kit.close')} onClick={onClose} />
    </div>
  );
}
