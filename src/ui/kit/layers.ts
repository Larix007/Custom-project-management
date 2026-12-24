// The stack of floating layers (popover, menu, drawer, dialog): Escape closes
// the top one only, and a portal host receives them above the page.
type CloseFn = () => void;

const stack: { close: CloseFn }[] = [];
let listening = false;

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const top = stack[stack.length - 1];
  if (!top) return;
  // A control that gives Escape a meaning of its own (cancel a cell edit, empty a filter) keeps it.
  if ((event.target as Element | null)?.closest?.('[data-escape-local]')) return;
  event.preventDefault();
  event.stopPropagation();
  top.close();
}

/** Registers a layer while it is open; returns the function that removes it. */
export function pushLayer(close: CloseFn): () => void {
  const entry = { close };
  stack.push(entry);
  if (!listening && typeof document !== 'undefined') {
    document.addEventListener('keydown', onKeyDown, true);
    listening = true;
  }
  return () => {
    const index = stack.indexOf(entry);
    if (index >= 0) stack.splice(index, 1);
  };
}

/** Number of layers open: global shortcuts stay quiet under a dialog. */
export function openLayers(): number {
  return stack.length;
}

/** The element floating layers are rendered into, created on first use. */
export function layerHost(): HTMLElement {
  let host = document.getElementById('layers');
  if (!host) {
    host = document.createElement('div');
    host.id = 'layers';
    document.body.appendChild(host);
  }
  return host;
}
