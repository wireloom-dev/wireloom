import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, FlowProvider, type Edge, type Node } from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';
import { Sidebar } from './sidebar';

/**
 * One flow shared with a component beside it: `<wl-flow-provider>` holds the state, `<wire-loom>` draws it,
 * and the sidebar uses `injectFlow()`.
 */
@Component({
  selector: 'app-basics-provider',
  imports: [Controls, Sidebar, Wireloom, FlowProvider],
  template: `
    <wl-flow-provider>
      <div class="basics provider-page">
        <app-provider-sidebar />
        <div class="provider-flow">
          <wire-loom connectionMode="loose" [(nodes)]="nodes" [(edges)]="edges">
            <wl-controls />
          </wire-loom>
        </div>
      </div>
    </wl-flow-provider>
  `,
  styleUrls: ['../basics.css', './provider.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class Provider {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2', animated: true },
    { id: 'e1-3', source: '1', target: '3' },
  ]);
}
