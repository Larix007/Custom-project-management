// The WBS diagram: the layout of the boxes in its two modes, folding, and the SVG exported.
import { describe, expect, it } from 'vitest';
import { DIAGRAM_SIZES, diagramSvg, fitTitle, layoutDiagram, SVG_THEME } from '../../../src/domain/outline/diagram';
import { outlineFixture } from '../../application/outline/support';

const TEXTS = { count: (done: number, leaves: number) => `${done} / ${leaves}`, hidden: (count: number) => `+${count}`, late: (late: number) => `${late} late` };

async function tree() {
  const f = await outlineFixture();
  const a = f.task('Études');
  const b = f.task('Plans', { parent: a });
  f.task('Plan de masse', { parent: b });
  f.task('Permis', { parent: a });
  f.task('Travaux');
  return f;
}

describe('the WBS diagram', () => {
  it('org chart: one box per node, children under their parent, parents centred over them, no two boxes overlap', async () => {
    const f = await tree();
    const { outline, rollUps } = f.model();
    const diagram = layoutDiagram(outline, rollUps, new Set(), 'chart');
    expect(diagram.boxes.map((box) => box.title)).toEqual(expect.arrayContaining(['Chantier', 'Études', 'Plans', 'Plan de masse', 'Permis', 'Travaux']));
    expect(diagram.boxes).toHaveLength(outline.nodes.length + 1);
    const box = (title: string) => diagram.boxes.find((candidate) => candidate.title === title)!;
    expect(box('Études').y).toBeGreaterThan(box('Chantier').y);
    expect(box('Plans').y).toBeGreaterThan(box('Études').y);
    // The only child of Plans is a leaf: it is stacked under it, indented.
    expect(box('Plan de masse').y).toBeGreaterThan(box('Plans').y);
    expect(box('Plan de masse').x).toBe(box('Plans').x + DIAGRAM_SIZES.indent);
    expect(box('Plans').y).toBe(box('Permis').y);
    // A parent sits over the middle of its children.
    const middle = (title: string): number => box(title).x + box(title).width / 2;
    expect(middle('Études')).toBeCloseTo((middle('Plans') + middle('Permis')) / 2, 5);
    for (const one of diagram.boxes) {
      for (const other of diagram.boxes) {
        if (one === other) continue;
        const apart = one.x + one.width <= other.x || other.x + other.width <= one.x || one.y + one.height <= other.y || other.y + other.height <= one.y;
        expect(apart, `${one.title} / ${other.title}`).toBe(true);
      }
    }
    // One link per box but the root; the drawing holds them all.
    expect(diagram.links).toHaveLength(diagram.boxes.length - 1);
    expect(diagram.width).toBeGreaterThanOrEqual(Math.max(...diagram.boxes.map((one) => one.x + one.width)));
    expect(diagram.height).toBeGreaterThanOrEqual(Math.max(...diagram.boxes.map((one) => one.y + one.height)));
  });

  it('indented outline: one box per line, each level further right', async () => {
    const f = await tree();
    const { outline, rollUps } = f.model();
    const diagram = layoutDiagram(outline, rollUps, new Set(), 'outline');
    const box = (title: string) => diagram.boxes.find((candidate) => candidate.title === title)!;
    const ys = diagram.boxes.map((one) => one.y);
    expect(new Set(ys).size).toBe(ys.length);
    expect(box('Études').x).toBeGreaterThan(box('Chantier').x);
    expect(box('Plans').x).toBeGreaterThan(box('Études').x);
    expect(box('Plan de masse').x).toBeGreaterThan(box('Plans').x);
    expect(box('Travaux').x).toBe(box('Études').x);
    expect(box('Travaux').y).toBeGreaterThan(box('Permis').y);
  });

  it('a folded node keeps its box and its counts, and hides what is under it', async () => {
    const f = await tree();
    const { outline, rollUps } = f.model();
    const studies = f.node('Études');
    const diagram = layoutDiagram(outline, rollUps, new Set([studies.key]), 'chart');
    expect(diagram.boxes.map((box) => box.title).sort()).toEqual(['Chantier', 'Travaux', 'Études']);
    const box = diagram.boxes.find((candidate) => candidate.key === studies.key)!;
    // Plans, Plan de masse and Permis are hidden under it; its counts still read its two leaves.
    expect(box).toMatchObject({ collapsed: true, hasChildren: true, hidden: 3, leaves: 2 });
    expect(diagramSvg(diagram, TEXTS)).toContain('0 / 2 · +3');
  });

  it('exports a standalone SVG: codes, titles and counts as text, special characters escaped, sized to the drawing', async () => {
    const f = await tree();
    f.task('R&D <essais>');
    const { outline, rollUps } = f.model();
    const diagram = layoutDiagram(outline, rollUps, new Set(), 'chart');
    const svg = diagramSvg(diagram, TEXTS, SVG_THEME);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(`width="${diagram.width + 32}"`);
    expect(svg).toContain('R&amp;D &lt;essais&gt;');
    expect(svg).not.toContain('<essais>');
    expect(svg).toContain('>1.1.1<');
    expect(svg).toContain('>0 / 2<');
    // Nothing is fetched: no link, no script, no foreign content.
    expect(svg).not.toMatch(/href=|<script|<foreignObject|<image/);
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThanOrEqual(diagram.boxes.length);
  });

  it('cuts a title that does not fit its box, with an ellipsis', () => {
    expect(fitTitle('Court', DIAGRAM_SIZES.boxWidth)).toBe('Court');
    const long = fitTitle('Un titre vraiment beaucoup trop long pour tenir dans une boîte du diagramme', DIAGRAM_SIZES.boxWidth);
    expect(long.endsWith('…')).toBe(true);
    expect(long.length).toBeLessThan(60);
  });
});
