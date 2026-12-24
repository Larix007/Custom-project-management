// Draws the tree read from the Markdown of a topic: plain elements, never
// HTML taken from the text. A link to another topic opens it in the panel, a
// link to a command runs it (greyed with its reason when it cannot run here),
// an outside address opens in another tab.
import type { JSX } from 'preact';
import { linkTarget, type Block, type Inline } from '../../../domain/help';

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
      case 'table': return (
        <div key={index} class="help-md__table-wrap">
          <table class="help-md__table">
            <thead><tr>{block.header.map((cell, at) => <th key={at} scope="col">{inlines(cell, links)}</th>)}</tr></thead>
            <tbody>{block.rows.map((row, at) => <tr key={at}>{row.map((cell, col) => <td key={col}>{inlines(cell, links)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      default: return <hr key={index} />;
    }
  });
}

export function Markdown({ tree, links }: { tree: readonly Block[]; links: MarkdownLinks }): JSX.Element {
  return <div class="help-md">{blocks(tree, links)}</div>;
}
