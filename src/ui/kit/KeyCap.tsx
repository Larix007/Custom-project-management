// Keyboard hints: "Ctrl K" drawn as key caps.
import type { JSX } from 'preact';

export function KeyCap({ children }: { children: string }): JSX.Element {
  return <kbd class="keycap">{children}</kbd>;
}

/** A shortcut in its canonical writing ("Ctrl+Shift+K") as a row of key caps. */
export function Shortcut({ keys }: { keys: string }): JSX.Element {
  const parts = keys.split('+').map((part) => part.trim()).filter((part) => part.length > 0);
  const names: Record<string, string> = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: '↵', Escape: 'Esc', Delete: 'Del',
  };
  return (
    <span class="keycaps" aria-label={keys}>
      {parts.map((part) => <KeyCap key={part}>{names[part] ?? part}</KeyCap>)}
    </span>
  );
}
