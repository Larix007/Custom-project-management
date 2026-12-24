// Placement of a floating panel next to its anchor. Pure geometry.

const MARGIN = 8;
const GAP = 4;

/** Where a panel of this size goes next to its anchor, flipped and clamped to stay in the window. */
export function placePanel(
  anchor: { left: number; top: number; right: number; bottom: number },
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
  align: 'start' | 'end' = 'start',
): { left: number; top: number } {
  let left = align === 'end' ? anchor.right - panel.width : anchor.left;
  left = Math.max(MARGIN, Math.min(left, viewport.width - panel.width - MARGIN));
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - panel.height;
  const fitsBelow = below + panel.height <= viewport.height - MARGIN;
  const top = fitsBelow || above < MARGIN ? Math.min(below, Math.max(MARGIN, viewport.height - panel.height - MARGIN)) : above;
  return { left, top };
}
