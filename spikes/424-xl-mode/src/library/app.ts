// The library as it is, with `onlyRenderVisibleElements` and the edges on a canvas.
import { Component, signal, viewChild } from '@angular/core';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { createGraph, middle, viewportOf, around, NODE, type Data, type View } from '../shared/graph';
import { PlainNode } from '../shared/plain-node';
import { firstDraw, run, scenarios, warmUp, type Editor, type Scenario } from '../shared/scenarios';

const query = new URLSearchParams(location.search);
const count = Number(query.get('nodes') ?? 1000);
const view = (query.get('view') ?? 'near') as View;
/** As it comes from a server. */
const text = JSON.stringify(createGraph(count, query.get('measured') !== 'false'));
const centre = `n${String(middle(count))}`;

@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `
    <div class="beat"></div>
    <div class="pane">
      @if (isMounted()) {
        <wire-loom
          [(nodes)]="nodes"
          [(edges)]="edges"
          [nodeTypes]="nodeTypes"
          [defaultViewport]="viewport"
          [onlyRenderVisibleElements]="culling"
          minZoom="0.001"
          [autoPanOnNodeDrag]="false"
        />
      }
    </div>
  `,
})
export class LibraryApp {
  protected readonly nodeTypes = { plain: PlainNode };
  protected readonly viewport = viewportOf(count, view);
  protected readonly culling = query.get('culling') !== 'false';
  protected readonly isMounted = signal(false);
  protected readonly nodes = signal<Node<Data>[]>([]);
  protected readonly edges = signal<Edge[]>([]);
  private readonly flow = viewChild(Wireloom);

  constructor() {
    const instance = () => {
      const flow = this.flow();
      if (!flow) throw new Error('There is no flow.');
      return flow.instance;
    };
    const element = (id: string) => document.querySelector<HTMLElement>(`.angular-flow__node[data-id="${id}"]`);
    let selected: readonly string[] = [];
    const editor: Editor = {
      home: () => {
        void instance().setViewport(viewportOf(count, view));
      },
      select: (nodes) => {
        if (nodes === 'all') {
          this.nodes.update((all) => all.map((node) => ({ ...node, selected: true })));
          this.edges.update((all) => all.map((edge) => ({ ...edge, selected: true })));
          selected = [centre];
          return;
        }
        if (nodes === 'none') {
          this.nodes.update((all) => all.map((node) => (node.selected ? { ...node, selected: false } : node)));
          this.edges.update((all) => all.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)));
          selected = [];
          return;
        }
        const next = nodes.map((index) => `n${String(index)}`);
        instance().transact(() => {
          for (const id of selected) instance().updateNode(id, { selected: false });
          for (const id of next) instance().updateNode(id, { selected: true });
        });
        selected = next;
      },
      add: () => {
        const { x, y, zoom } = instance().getViewport();
        const position = { x: (300 - x) / zoom, y: (300 - y) / zoom };
        const type = 'plain';
        instance().transact(() => {
          instance().addNodes({ id: 'new', type, position, data: { label: 'New' }, ...NODE });
          instance().addEdges({ id: 'new', source: centre, target: 'new' });
        });
      },
      remove: () => {
        void instance().deleteElements({ nodes: [{ id: 'new' }] });
      },
      state: (kind) =>
        ({
          viewport: () => document.querySelector<HTMLElement>('.angular-flow__viewport')?.style.transform,
          drag: () => element(centre)?.style.transform,
          selection: () => document.querySelectorAll('.angular-flow__node.selected').length + (selected[0] ?? ''),
          elements: () => element('new') !== null,
        })[kind](),
      middle: () => {
        const box = element(centre)?.getBoundingClientRect() ?? new DOMRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      },
    };
    const all = scenarios(editor, around(count, Number(query.get('many') ?? 1000)));
    let current: Scenario | undefined;
    window.measure = {
      first: () =>
        firstDraw(
          () => {
            const graph = JSON.parse(text) as { nodes: Node<Data>[]; edges: Edge[] };
            this.nodes.set(graph.nodes);
            this.edges.set(graph.edges);
            this.isMounted.set(true);
          },
          // With lod the nodes are there and hidden.
          () =>
            (element(centre)?.checkVisibility({ visibilityProperty: !query.has('lod') }) ?? false) &&
            document.querySelector('canvas') !== null,
          () => document.getElementsByClassName('angular-flow__node').length,
        ),
      warmUp: async (name) => {
        current = all[name]?.();
        if (!current) throw new Error(`There is no scenario "${name}".`);
        await warmUp(current, editor);
      },
      run: async (steps, limit) => {
        if (!current) throw new Error('Nothing has begun.');
        return run(current, steps, limit, editor);
      },
      end: () => {
        current?.end?.();
        current = undefined;
      },
    };
  }
}
