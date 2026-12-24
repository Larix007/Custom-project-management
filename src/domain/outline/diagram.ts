// The WBS as a diagram: where each node of the breakdown is drawn, top-down
// like an organisation chart (the last tier stacked under its parent, as WBS
// charts are read) or as an indented outline, and the same drawing written as
// a standalone SVG for the export. Pure geometry: the screen draws the boxes
// it is given and never measures anything.
import type { NodeRollUp } from './rollup';
import type { NodeKind, Outline, OutlineNode } from './tree';

export type DiagramMode = 'chart' | 'outline';

export interface DiagramSizes {
  boxWidth: number;
  boxHeight: number;
  /** Between two sibling subtrees, side by side. */
  gapX: number;
  /** Between a parent and its children, one under the other. */
  gapY: number;
  /** Between two boxes of a stack, and the indent of a stack under its parent. */
  stackGap: number;
  indent: number;
}

export const DIAGRAM_SIZES: DiagramSizes = { boxWidth: 176, boxHeight: 58, gapX: 20, gapY: 34, stackGap: 10, indent: 22 };

export interface DiagramBox {
  key: string;
  kind: NodeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  code: string;
  title: string;
  color?: string;
  /** 0..100, or null when nothing counts. */
  progress: number | null;
  leaves: number;
  done: number;
  late: number;
  hasChildren: boolean;
  collapsed: boolean;
  /** Nodes hidden under a folded box. */
  hidden: number;
}

export interface DiagramLink {
  from: string;
  to: string;
  /** A polyline: the corners of the connector. */
  points: [number, number][];
}

export interface Diagram {
  mode: DiagramMode;
  boxes: DiagramBox[];
  links: DiagramLink[];
  width: number;
  height: number;
}

const countBelow = (node: OutlineNode): number => node.children.reduce((sum, child) => sum + 1 + countBelow(child), 0);

/**
 * Lays the tree out. `collapsed` holds the keys of the folded nodes; `rollUps` gives each box its
 * progress and its counts. In `chart` mode a node whose shown children are all leaves stacks them.
 */
export function layoutDiagram(
  outline: Outline, rollUps: ReadonlyMap<string, NodeRollUp>, collapsed: ReadonlySet<string>, mode: DiagramMode, sizes: DiagramSizes = DIAGRAM_SIZES,
): Diagram {
  const boxes: DiagramBox[] = [];
  const links: DiagramLink[] = [];
  const shownChildren = (node: OutlineNode): OutlineNode[] => (collapsed.has(node.key) ? [] : node.children);
  const isLeaf = (node: OutlineNode): boolean => shownChildren(node).length === 0;
  const stacks = (node: OutlineNode): boolean => mode === 'outline' || shownChildren(node).every(isLeaf);

  const box = (node: OutlineNode, x: number, y: number): DiagramBox => {
    const roll = rollUps.get(node.key);
    const made: DiagramBox = {
      key: node.key, kind: node.kind, x, y, width: sizes.boxWidth, height: sizes.boxHeight, code: node.code, title: node.title, color: node.color,
      progress: roll?.progress ?? null, leaves: roll?.leaves ?? 0, done: roll?.done ?? 0, late: roll?.late ?? 0,
      hasChildren: node.children.length > 0, collapsed: collapsed.has(node.key) && node.children.length > 0,
      hidden: collapsed.has(node.key) ? countBelow(node) : 0,
    };
    boxes.push(made);
    return made;
  };

  /** A node and everything under it as an indented list; returns the y under the last box drawn. */
  const stack = (node: OutlineNode, x: number, y: number): number => {
    const own = box(node, x, y);
    let next = y + sizes.boxHeight + sizes.stackGap;
    const trunk = x + sizes.indent / 2;
    for (const child of shownChildren(node)) {
      const middle = next + sizes.boxHeight / 2;
      links.push({ from: own.key, to: child.key, points: [[trunk, y + sizes.boxHeight], [trunk, middle], [x + sizes.indent, middle]] });
      next = stack(child, x + sizes.indent, next);
    }
    return next;
  };

  const depthOfStack = (node: OutlineNode): number => shownChildren(node).reduce((deepest, child) => Math.max(deepest, 1 + depthOfStack(child)), 0);
  const widthOf = (node: OutlineNode): number => {
    const children = shownChildren(node);
    if (children.length === 0) return sizes.boxWidth;
    if (stacks(node)) return sizes.boxWidth + sizes.indent * depthOfStack(node);
    return Math.max(sizes.boxWidth, children.reduce((sum, child) => sum + widthOf(child), 0) + sizes.gapX * (children.length - 1));
  };

  let bottom = 0;
  /** A node centred over its children, side by side; returns nothing: the boxes are pushed. */
  const spread = (node: OutlineNode, left: number, top: number): void => {
    const children = shownChildren(node);
    const width = widthOf(node);
    if (children.length === 0 || stacks(node)) {
      bottom = Math.max(bottom, stack(node, left, top) - sizes.stackGap);
      return;
    }
    const own = box(node, left + (width - sizes.boxWidth) / 2, top);
    const childTop = top + sizes.boxHeight + sizes.gapY;
    const rail = top + sizes.boxHeight + sizes.gapY / 2;
    const used = children.reduce((sum, child) => sum + widthOf(child), 0) + sizes.gapX * (children.length - 1);
    let x = left + (width - used) / 2;
    const from = own.x + sizes.boxWidth / 2;
    for (const child of children) {
      const childWidth = widthOf(child);
      // The connector reaches the box of the child, which a stack keeps at the left of its subtree.
      const to = (isLeaf(child) || stacks(child) ? x : x + (childWidth - sizes.boxWidth) / 2) + sizes.boxWidth / 2;
      links.push({ from: own.key, to: child.key, points: [[from, top + sizes.boxHeight], [from, rail], [to, rail], [to, childTop]] });
      spread(child, x, childTop);
      x += childWidth + sizes.gapX;
    }
    bottom = Math.max(bottom, childTop + sizes.boxHeight);
  };

  if (mode === 'outline') bottom = stack(outline.root, 0, 0) - sizes.stackGap;
  else spread(outline.root, 0, 0);
  const width = boxes.reduce((widest, item) => Math.max(widest, item.x + item.width), 0);
  return { mode, boxes, links, width, height: Math.max(bottom, sizes.boxHeight) };
}

export interface SvgTexts {
  /** "3 / 5": leaves done out of the leaves. */
  count(done: number, leaves: number): string;
  hidden(count: number): string;
  late(count: number): string;
}

export interface SvgTheme {
  ink: string;
  muted: string;
  surface: string;
  line: string;
  accent: string;
  track: string;
  late: string;
  font: string;
}

export const SVG_THEME: SvgTheme = {
  ink: '#111318', muted: '#636A76', surface: '#FFFFFF', line: '#D3D6DB', accent: '#4338CA', track: '#EDEEF0', late: '#B4530A',
  font: 'Inter, system-ui, -apple-system, Segoe UI, sans-serif',
};

const escapeXml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Cuts a title to what a box holds (about one character per 6.2 px at 12 px), with an ellipsis. */
export function fitTitle(title: string, width: number, charWidth = 6.2): string {
  const max = Math.max(4, Math.floor((width - 20) / charWidth));
  return title.length <= max ? title : `${title.slice(0, max - 1).trimEnd()}…`;
}

/** The diagram as a standalone SVG document: what "Export SVG" saves and what the PNG export rasterises. */
export function diagramSvg(diagram: Diagram, texts: SvgTexts, theme: SvgTheme = SVG_THEME, margin = 16): string {
  const width = Math.ceil(diagram.width + margin * 2);
  const height = Math.ceil(diagram.height + margin * 2);
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${escapeXml(theme.font)}" font-size="12">`,
    `<rect width="${width}" height="${height}" fill="${theme.surface}"/>`,
    `<g transform="translate(${margin} ${margin})">`,
  ];
  for (const link of diagram.links) {
    out.push(`<polyline fill="none" stroke="${theme.line}" stroke-width="1.5" points="${link.points.map(([x, y]) => `${x},${y}`).join(' ')}"/>`);
  }
  for (const item of diagram.boxes) {
    const edge = item.color ?? (item.kind === 'root' ? theme.accent : theme.line);
    const strong = item.kind === 'root' || item.kind === 'group' || item.kind === 'line';
    out.push(`<g transform="translate(${item.x} ${item.y})">`);
    out.push(`<rect width="${item.width}" height="${item.height}" rx="8" fill="${theme.surface}" stroke="${edge}" stroke-width="${strong ? 2 : 1}"/>`);
    if (item.color) out.push(`<rect width="5" height="${item.height}" rx="2" fill="${item.color}"/>`);
    if (item.code) out.push(`<text x="12" y="17" fill="${theme.muted}" font-size="11">${escapeXml(item.code)}</text>`);
    out.push(`<text x="12" y="${item.code ? 33 : 24}" fill="${theme.ink}" font-weight="${strong ? 600 : 400}">${escapeXml(fitTitle(item.title, item.width))}</text>`);
    if (item.progress !== null) {
      const track = item.width - 24;
      out.push(`<rect x="12" y="${item.height - 14}" width="${track}" height="4" rx="2" fill="${theme.track}"/>`);
      out.push(`<rect x="12" y="${item.height - 14}" width="${Math.round((track * item.progress) / 100)}" height="4" rx="2" fill="${theme.accent}"/>`);
    }
    const notes = [
      item.hasChildren ? texts.count(item.done, item.leaves) : '', item.late > 0 ? texts.late(item.late) : '', item.collapsed ? texts.hidden(item.hidden) : '',
    ].filter((note) => note !== '').join(' · ');
    if (notes) out.push(`<text x="${item.width - 10}" y="17" text-anchor="end" fill="${item.late > 0 ? theme.late : theme.muted}" font-size="10">${escapeXml(notes)}</text>`);
    out.push('</g>');
  }
  out.push('</g>', '</svg>');
  return out.join('');
}
