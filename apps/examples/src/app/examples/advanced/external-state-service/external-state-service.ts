import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { Wireloom, Panel, addEdge, type Connection } from '@wireloom/core';
import { FlowService } from './flow-service';

/**
 * The state of the flow lives in a service of the application: its writable signals are bound both ways, and
 * the buttons change it without the flow being asked.
 */
@Component({
  selector: 'app-advanced-external-state-service',
  imports: [Panel, Wireloom],
  providers: [FlowService],
  template: `
    <div class="advanced">
      <wire-loom fitView [(nodes)]="store.nodes" [(edges)]="store.edges" (connect)="link($event)">
        <wl-panel position="top-right" class="buttons">
          <button type="button" (click)="store.shuffle()">shuffle positions</button>
          <button type="button" (click)="store.toggleClass()">toggle dark</button>
          <button type="button" (click)="count()">log</button>
          <button type="button" (click)="store.reset()">reset</button>
        </wl-panel>
        <wl-panel position="top-left"
          ><output class="readout">{{ message() }}</output></wl-panel
        >
      </wire-loom>
    </div>
  `,
  styleUrl: '../advanced.css',
  encapsulation: ViewEncapsulation.None,
})
export default class ExternalStateService {
  protected readonly store = inject(FlowService);
  protected readonly message = signal('');

  protected link(connection: Connection): void {
    this.store.edges.update((edges) => addEdge(connection, edges));
  }

  protected count(): void {
    this.message.set(`${String(this.store.nodes().length)} nodes, ${String(this.store.edges().length)} edges`);
  }
}
