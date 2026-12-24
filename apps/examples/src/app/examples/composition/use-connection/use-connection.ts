import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { MiniMap } from '@wireloom/core/minimap';
import { ConnectionStatePanel } from './connection-state';

/** The hook `useConnection()` is `injectConnection()`. Drag from a handle and watch the panel. */
@Component({
  selector: 'app-composition-use-connection',
  imports: [Background, ConnectionStatePanel, MiniMap, Panel, Wireloom],
  template: `
    <div class="composition">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-background />
        <wl-minimap />
        <wl-panel position="top-left"><app-connection-state /></wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrl: '../composition.css',
  encapsulation: ViewEncapsulation.None,
})
export default class UseConnection {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1', target: '2' },
    { id: 'e1-3', source: '1', target: '3' },
  ]);
}
