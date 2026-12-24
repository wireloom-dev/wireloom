import { Component, Directive, inject, model, signal, ViewEncapsulation, type OnChanges } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import {
  ENTITY_ORIGIN,
  EdgesState,
  NodesState,
  WlEdge,
  WlEdgeLayer,
  WlHandle,
  WlNode,
  WlPane,
  WlViewport,
} from '@wireloom/primitives';

/*
 * What the specs of this directory share: the least an application needs for a flow of two arrays. With this
 * name the file is type checked, and is neither run as a spec nor shipped or counted.
 */

/** Gives a headless flow its nodes and edges from two arrays, as the kit does. */
@Directive({ selector: '[wlFlow][appArrays]' })
export class Arrays implements OnChanges {
  readonly nodes = model<Node[]>();
  readonly edges = model<Edge[]>();
  private readonly bindings = [
    inject(NodesState).connectArray({
      value: this.nodes,
      initial: signal(undefined),
      write: (nodes) => {
        this.nodes.set(nodes);
      },
    }),
    inject(EdgesState).connectArray({
      value: this.edges,
      initial: signal(undefined),
      write: (edges) => {
        this.edges.set(edges);
      },
    }),
  ];

  ngOnChanges(): void {
    for (const binding of this.bindings) binding.sync();
  }
}

/** Shows every node and edge of the flow around it. */
@Component({
  selector: 'app-canvas',
  // Below the element of the flow, which provides it too: the nodes and edges here only show the arrays.
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  encapsulation: ViewEncapsulation.None,
  imports: [WlEdge, WlEdgeLayer, WlHandle, WlNode, WlPane, WlViewport],
  template: `
    <div wlPane>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (id of edges.ids(); track id) {
            <svg:g wlEdge [id]="id"></svg:g>
          }
        </svg>
        @for (id of nodes.ids(); track id) {
          <section wlNode [id]="id">
            <i wlHandle type="target" position="left"></i>
            <i wlHandle type="source" position="right"></i>
          </section>
        }
      </div>
    </div>
  `,
})
export class Canvas {
  protected readonly nodes = inject(NodesState);
  protected readonly edges = inject(EdgesState);
}

/** `a`, `b` and `c` in a row, `a` connected to `b`. */
export const row = (): { nodes: Node[]; edges: Edge[] } => ({
  nodes: ['a', 'b', 'c'].map((id, index) => ({ id, position: { x: index * 200, y: 0 }, data: { label: id } })),
  edges: [{ id: 'ab', source: 'a', target: 'b' }],
});
