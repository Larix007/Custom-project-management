// A generic workspace with one project and a breakdown built by title, for the tests of the outline.
import { outlineModel, type OutlineModel } from '../../../src/application/outline/context';
import type { OutlineNode } from '../../../src/domain/outline/tree';
import { genericFixture } from '../work/support';

export type Fixture = Awaited<ReturnType<typeof genericFixture>> & {
  /** Creates a task; `parent` and `phase` are titles / names already created. */
  task(title: string, values?: Record<string, unknown>): string;
  phase(name: string, sort: number): string;
  model(): OutlineModel;
  node(title: string): OutlineNode;
  /** "code title" of every row, in display order. */
  rows(): string[];
  id(title: string): string;
};

export async function outlineFixture(): Promise<Fixture> {
  const f = await genericFixture();
  const ids = new Map<string, string>();
  let sort = 0;
  const model = (): OutlineModel => outlineModel(f.ws, f.project.id)!;
  const node = (title: string): OutlineNode => {
    const found = model().outline.nodes.find((candidate) => candidate.title === title);
    if (!found) throw new Error(`no row titled ${title}`);
    return found;
  };
  return {
    ...f,
    task(title, values = {}) {
      sort += 10;
      const id = f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('workItem', { project: f.project.id, title, sort, ...values }).id);
      ids.set(title, id);
      return id;
    },
    phase(name, order) {
      const id = f.ws.store.tx({ label: 'fixture' }, (w) => w.insert('phase', { project: f.project.id, name, sort: order }).id);
      ids.set(name, id);
      return id;
    },
    model, node,
    rows: () => model().outline.nodes.map((candidate) => `${candidate.code} ${candidate.title}`),
    id: (title) => ids.get(title) ?? node(title).id,
  };
}
