import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Panel, Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { WlHistory } from '@wireloom/plugins/history';
import { orthogonalRouter, withEdgeRouting } from '@wireloom/routing';
import { cornerRouter } from './corner-router';
import { edges, nodes } from './elements';
import { UndoButtons } from './undo-buttons';

/**
 * Edges that go around nodes, side by side and over each other on bridges. Drag a node into the way of an edge. The
 * edge to "Archive" has a router of this page.
 */
@Component({
  selector: 'app-routed-edges',
  imports: [Panel, UndoButtons, WlHistory, Wireloom],
  providers: [provideWireloom(withEdgeRouting({ routed: orthogonalRouter(), corner: cornerRouter }))],
  template: `
    <div class="routing-page">
      <wire-loom wlHistory fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-panel position="top-left" class="buttons"><app-undo-buttons /></wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../routing.css',
  encapsulation: ViewEncapsulation.None,
})
export default class RoutedEdges {
  protected readonly nodes = signal<Node[]>(nodes);
  protected readonly edges = signal<Edge[]>(edges);
}
