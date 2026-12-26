// Draws the tree read from the Markdown of a topic: plain elements, never
// HTML taken from the text. A link to another topic opens it in the panel, a
// link to a command runs it (greyed with its reason when it cannot run here),
// an outside address opens in another tab.
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { inlineText, linkTarget, type Block, type Inline } from '../../../domain/help';
import { DataGrid, type GridColumn } from '../../kit/grid';

export interface MarkdownLinks {
  openTopic(id: string): void;
  /** Whether a topic exists: a link to a missing one is shown as plain text. */
  hasTopic(id: string): boolean;
  runCommand(id: string): void;
  /** `true`, or why the command cannot run; undefined when it does not exist. */
  commandState(id: string): true | string | undefined;
}

function inlines(list: readonly Inline[], links: MarkdownLinks): (JSX.Element | string)[] {
  return list.map((inline, index) => {
    if (inline.kind === 'text') return inline.text;
    if (inline.kind === 'code') return <code key={index} class="help-md__code">{inline.text}</code>;
    if (inline.kind === 'strong') return <strong key={index}>{inlines(inline.children, links)}</strong>;
    if (inline.kind === 'em') return <em key={index}>{inlines(inline.children, links)}</em>;
    const target = linkTarget(inline.target);
    const children = inlines(inline.children, links);
    if (target.kind === 'topic' && links.hasTopic(target.topic)) {
      return <button key={index} type="button" class="help-md__link" data-help-topic={target.topic} onClick={() => links.openTopic(target.topic)}>{children}</button>;
    }
    if (target.kind === 'command') {
      const state = links.commandState(target.command);
      if (state === undefined) return <span key={index}>{children}</span>;
      return (
        <button
          key={index} type="button" class="help-md__link help-md__link--command" data-help-command={target.command}
          aria-disabled={state === true ? undefined : true} title={state === true ? undefined : state}
          onClick={() => (state === true ? links.runCommand(target.command) : undefined)}
        >{children}</button>
      );
    }
    if (target.kind === 'external') return <a key={index} class="help-md__link" href={target.href} target="_blank" rel="noopener noreferrer">{children}</a>;
    return <span key={index}>{children}</span>;
  });
}

function blocks(list: readonly Block[], links: MarkdownLinks): JSX.Element[] {
  return list.map((block, index) => {
    switch (block.kind) {
      case 'heading': {
        const content = inlines(block.children, links);
        if (block.level === 1) return <h2 key={index} class="help-md__h1">{content}</h2>;
        if (block.level === 2) return <h3 key={index} class="help-md__h2">{content}</h3>;
        if (block.level === 3) return <h4 key={index} class="help-md__h3">{content}</h4>;
        return <h5 key={index} class="help-md__h4">{content}</h5>;
      }
      case 'paragraph': return <p key={index}>{inlines(block.children, links)}</p>;
      case 'list': {
        const items = block.items.map((item, at) => <li key={at}>{inlines(item.children, links)}{item.blocks.length > 0 ? blocks(item.blocks, links) : null}</li>);
        return block.ordered ? <ol key={index}>{items}</ol> : <ul key={index}>{items}</ul>;
      }
      case 'quote': return <aside key={index} class={`help-md__note help-md__note--${block.tone}`} role="note">{blocks(block.blocks, links)}</aside>;
      case 'code': return <pre key={index} class="help-md__pre">{block.text}</pre>;
      case 'table': return <ReferenceTable key={index} block={block} links={links} />;
      default: return <hr key={index} />;
    }
  });
}

type TableBlock = Extract<Block, { kind: 'table' }>;
const CHAR = 6.6;
const LINE = 17;
const MAX_ROWS = 14;

/**
 * A table of a topic is a table like another (architecture § 8 bis B): sorted, filtered, searched,
 * copied, exported. Its texts are sentences: the columns share the width by what they hold and the
 * rows take the lines the longest text needs.
 */
function ReferenceTable({ block, links }: { block: TableBlock; links: MarkdownLinks }): JSX.Element {
  const wrap = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const element = wrap.current;
    if (!element) return undefined;
    const read = (): void => setRoom(element.clientWidth);
    read();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, []);
  const texts = block.rows.map((row) => row.map(inlineText));
  const longest = block.header.map((cell, col) => Math.max(inlineText(cell).length, ...texts.map((row) => (row[col] ?? '').length)));
  const natural = longest.map((length) => Math.min(300, Math.max(90, length * CHAR + 24)));
  // The columns share the width of the page (the panel of the help is narrow): nothing is cut on the right.
  const scale = room > 0 ? (room - (block.rows.length > MAX_ROWS ? 18 : 4)) / natural.reduce((sum, width) => sum + width, 0) : 1;
  const widths = natural.map((width) => Math.max(64, Math.floor(width * scale)));
  const lines = Math.max(1, ...texts.flatMap((row) => row.map((text, col) => Math.ceil((text.length * CHAR) / Math.max(24, (widths[col] ?? 90) - 20)))));
  const columns: GridColumn<number>[] = block.header.map((cell, col) => ({
    id: `c${col}`, title: inlineText(cell), kind: 'text', width: widths[col], value: (row) => texts[row]?.[col] ?? '',
    render: (row) => inlines(block.rows[row]?.[col] ?? [], links),
  }));
  return (
    <div class="help-md__table-wrap" ref={wrap}>
      <DataGrid<number>
        label={block.header.map(inlineText).join(', ')} columns={columns} rows={block.rows.map((_, at) => at)} rowId={(row) => String(row)} selectable={false}
        embedded={{ maxRows: MAX_ROWS }} wrap rowHeight={Math.max(28, lines * LINE + 12)} features={{ fill: false, group: false }}
      />
    </div>
  );
}

export function Markdown({ tree, links }: { tree: readonly Block[]; links: MarkdownLinks }): JSX.Element {
  return <div class="help-md">{blocks(tree, links)}</div>;
}
