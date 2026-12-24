import { Component } from '@angular/core';
import { injectFlow, injectNodes, injectViewport } from '@wireloom/core';

/** Not part of the flow, and beside it: it reads the flow with inject functions and writes through it. */
@Component({
  selector: 'app-provider-sidebar',
  template: `
    <p>This sidebar reads the state of the flow from outside <code>&lt;wire-loom&gt;</code>.</p>
    <h2>Zoom and pan transform</h2>
    <output class="transform">
      [{{ viewport().x.toFixed(2) }}, {{ viewport().y.toFixed(2) }}, {{ viewport().zoom.toFixed(2) }}]
    </output>
    <h2>Nodes</h2>
    <ul>
      @for (node of nodes(); track node.id) {
        <li [class.chosen]="node.selected">
          Node {{ node.id }} - x: {{ node.position.x.toFixed(2) }}, y: {{ node.position.y.toFixed(2) }}
        </li>
      }
    </ul>
    <button type="button" (click)="selectAll()">select all nodes</button>
  `,
  host: { role: 'complementary', 'aria-label': 'State of the flow' },
})
export class Sidebar {
  private readonly flow = injectFlow();

  protected readonly nodes = injectNodes();
  protected readonly viewport = injectViewport();

  protected selectAll(): void {
    this.flow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: true })));
  }
}
