// The stack of floating layers (popover, menu, drawer, dialog): Escape closes
// the top one only, and a portal host receives them above the page. The
// rules live in layer-rules.ts; this file binds them to the document.
import { createLayerStack, escapeCloses, layerRank, type LayerEntry } from './layer-rules';

type CloseFn = () => void;

export interface LayerOptions {
  /** A dialog: Escape closes it wherever the focus is, and it stands in front of the dialogs opened before it. */
  modal?: boolean;
  /** A dialog that waits for an answer: in front of the ordinary dialogs, whenever they are drawn. */
  front?: boolean;
  /** The element of the layer, to know whether the focus is inside. */
  element?: () => Element | null;
}

const stack = createLayerStack();
const elements = new WeakMap<LayerEntry, () => Element | null>();
let listening = false;

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const top = stack.top();
  if (!top) return;
  const target = event.target as Element | null;
  // A control that gives Escape a meaning of its own (cancel a cell edit, empty a filter) keeps it,
  // except behind a dialog: the focus was left outside it and Escape still closes it.
  const targetLocal = Boolean(target?.closest?.('[data-escape-local]'));
  const box = elements.get(top)?.() ?? null;
  const targetInTop = box !== null && target !== null && box.contains(target);
  if (!escapeCloses({ topModal: top.modal, targetInTop, targetLocal })) return;
  event.preventDefault();
  event.stopPropagation();
  top.close();
}

/** Registers a layer while it is open; returns the function that removes it. */
export function pushLayer(close: CloseFn, options: LayerOptions = {}): (() => void) & { depth: number; rank: number; isFront(): boolean } {
  const entry = stack.push(close, { modal: options.modal, front: options.front });
  if (options.element) elements.set(entry, options.element);
  if (!listening && typeof document !== 'undefined') {
    document.addEventListener('keydown', onKeyDown, true);
    listening = true;
  }
  const pop = (): void => stack.remove(entry);
  return Object.assign(pop, { depth: entry.depth, rank: layerRank(entry), isFront: () => stack.isFront(entry) });
}

/** Number of layers open: global shortcuts stay quiet under a dialog. */
export function openLayers(): number {
  return stack.size();
}

/** Number of dialogs open. */
export function openDialogs(): number {
  return stack.modals();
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
