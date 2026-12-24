// Keyboard shortcuts: one canonical writing ("Ctrl+Shift+K") shared by the
// registry, the menus and the key handler.

/** What the key handler needs of a keyboard event (no DOM type in the core). */
export interface KeyStroke {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

const MODIFIER_ORDER = ['Ctrl', 'Alt', 'Shift'] as const;
const KEY_NAMES: Record<string, string> = {
  esc: 'Escape', escape: 'Escape', del: 'Delete', delete: 'Delete', ins: 'Insert', insert: 'Insert',
  enter: 'Enter', return: 'Enter', space: 'Space', ' ': 'Space', tab: 'Tab', backspace: 'Backspace',
  up: 'ArrowUp', arrowup: 'ArrowUp', down: 'ArrowDown', arrowdown: 'ArrowDown', left: 'ArrowLeft',
  arrowleft: 'ArrowLeft', right: 'ArrowRight', arrowright: 'ArrowRight', home: 'Home', end: 'End',
  pageup: 'PageUp', pagedown: 'PageDown', plus: '+',
};

function keyName(key: string): string {
  const lower = key.toLowerCase();
  if (KEY_NAMES[lower]) return KEY_NAMES[lower]!;
  if (/^f\d{1,2}$/.test(lower)) return lower.toUpperCase();
  return key.length === 1 ? key.toUpperCase() : key;
}

/**
 * The canonical writing of a shortcut: modifiers in the order Ctrl, Alt,
 * Shift, then the key ("ctrl+k" → "Ctrl+K"; "Cmd" and "Meta" read as Ctrl).
 * "" for a shortcut without a key.
 */
export function normalizeShortcut(shortcut: string): string {
  const parts = shortcut.split(/\s*\+\s*|\s+/).filter((part) => part.length > 0);
  // "Ctrl++" names the plus key.
  if (/\+\s*\+$/.test(shortcut.trim())) parts.push('+');
  const modifiers = new Set<string>();
  let key = '';
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta' || lower === 'mod') modifiers.add('Ctrl');
    else if (lower === 'alt' || lower === 'option') modifiers.add('Alt');
    else if (lower === 'shift') modifiers.add('Shift');
    else key = keyName(part);
  }
  if (!key) return '';
  return [...MODIFIER_ORDER.filter((m) => modifiers.has(m)), key].join('+');
}

/** The canonical shortcut a key stroke spells; "" for a modifier pressed alone. */
export function shortcutOfKey(stroke: KeyStroke): string {
  if (['Control', 'Meta', 'Shift', 'Alt', 'AltGraph'].includes(stroke.key)) return '';
  const parts: string[] = [];
  if (stroke.ctrlKey || stroke.metaKey) parts.push('Ctrl');
  if (stroke.altKey) parts.push('Alt');
  if (stroke.shiftKey) parts.push('Shift');
  parts.push(keyName(stroke.key));
  return parts.join('+');
}
