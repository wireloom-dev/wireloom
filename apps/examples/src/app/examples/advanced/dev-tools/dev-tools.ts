import { Component, ViewEncapsulation, signal } from '@angular/core';
import { Wireloom, Panel, type Edge, type Node } from '@wireloom/core';
import { ChangeLogger } from './change-logger';
import { NodeInspector } from './node-inspector';

/**
 * Watching what a flow does, with public API: `injectInternalNodes()` for what it knows about each node, and
 * the `transaction` event for every change.
 */
@Component({
  selector: 'app-advanced-dev-tools',
  imports: [ChangeLogger, NodeInspector, Panel, Wireloom],
  template: `
    <div class="advanced tools-page">
      <wire-loom fitView [(nodes)]="nodes" [(edges)]="edges">
        <wl-panel position="top-left" class="buttons">
          <button type="button" [attr.aria-pressed]="inspect()" (click)="inspect.set(!inspect())">
            Node Inspector
          </button>
          <button type="button" [attr.aria-pressed]="logging()" (click)="logging.set(!logging())">Change Logger</button>
        </wl-panel>
        @if (inspect()) {
          <app-node-inspector />
        }
        @if (logging()) {
          <app-change-logger />
        }
      </wire-loom>
    </div>
  `,
  styles: `
    .tools-page button[aria-pressed='true'] {
      background: #222;
      color: #fff;
    }
    .tools-page .info {
      position: absolute;
      color: #555;
      font: 9px monospace;
      white-space: nowrap;
    }
    .tools-page .log {
      width: 260px;
      max-height: 60%;
      overflow: auto;
      padding: 8px;
      background: #fff;
      color: #222;
      font: 11px monospace;
    }
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class DevTools {
  protected readonly inspect = signal(false);
  protected readonly logging = signal(false);

  protected readonly nodes = signal<Node[]>([
    { id: '1a', type: 'input', data: { label: 'Node 1' }, position: { x: 250, y: 5 } },
    { id: '2a', data: { label: 'Node 2' }, position: { x: 100, y: 100 } },
    { id: '3a', data: { label: 'Node 3' }, position: { x: 400, y: 100 } },
    { id: '4a', data: { label: 'Node 4' }, position: { x: 400, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-2', source: '1a', target: '2a' },
    { id: 'e1-3', source: '1a', target: '3a' },
  ]);
}
