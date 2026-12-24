import { Component, signal } from '@angular/core';
import { Panel, Wireloom, injectFlow, provideFlow, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';

const places = [
  [0, 0],
  [0, 200],
  [200, 0],
  [1000, 0],
  [1000, 200],
  [800, 0],
  [0, 1000],
  [0, 800],
  [200, 1000],
  [1000, 1000],
  [800, 1000],
  [1000, 800],
] as const;

/**
 * A minimap that can be dragged and zoomed (`pannable`, `zoomable`), either way round (`inversePan`), and that
 * reports clicks on itself and on its nodes.
 */
@Component({
  selector: 'app-interactive-minimap',
  imports: [Background, Controls, MiniMap, Panel, Wireloom],
  providers: [provideFlow()],
  template: `
    <wire-loom [(nodes)]="nodes" [minZoom]="0.2" [maxZoom]="4" [selectNodesOnDrag]="false" fitView>
      <wl-background variant="dots" />
      <wl-minimap
        pannable
        zoomable
        [inversePan]="inverse()"
        (minimapClick)="say('minimap at ' + $event.position.x.toFixed() + ', ' + $event.position.y.toFixed())"
        (nodeClick)="lastNode.set('minimap node ' + $event.node.id)"
      />
      <wl-controls />
      <wl-panel position="top-right">
        <button type="button" (click)="reset()">reset transform</button>
        <button type="button" (click)="shuffle()">change positions</button>
        <button type="button" (click)="toggleClasses()">toggle classes</button>
        <button type="button" (click)="document()">toObject</button>
        <button type="button" [attr.aria-pressed]="inverse()" (click)="inverse.set(!inverse())">inverse pan</button>
        <output>{{ last() }}</output>
        <output>{{ lastNode() }}</output>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    output {
      display: block;
    }
    wire-loom ::ng-deep .angular-flow__node.marked {
      border-style: dashed;
    }
  `,
})
export default class InteractiveMinimap {
  private readonly flow = injectFlow();

  protected readonly inverse = signal(false);
  protected readonly last = signal('Nothing yet');
  // A click on a node of the minimap is a click on the minimap too: each has a line of its own.
  protected readonly lastNode = signal('');
  protected readonly nodes = signal<Node[]>(
    places.map(([x, y], index) => ({
      id: String(index + 1),
      data: { label: `Node ${String(index + 1)}` },
      position: { x, y },
    })),
  );

  protected say(what: string): void {
    this.last.set(what);
  }

  protected reset(): void {
    void this.flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }

  protected shuffle(): void {
    this.flow.setNodes((nodes) =>
      nodes.map((node) => ({ ...node, position: { x: Math.random() * 400, y: Math.random() * 400 } })),
    );
  }

  protected toggleClasses(): void {
    this.flow.setNodes((nodes) => nodes.map((node) => ({ ...node, class: node.class === 'marked' ? '' : 'marked' })));
  }

  protected document(): void {
    const { nodes, edges, viewport } = this.flow.toObject();
    this.say(`${String(nodes.length)} nodes, ${String(edges.length)} edges, zoom ${viewport.zoom.toFixed(2)}`);
  }
}
