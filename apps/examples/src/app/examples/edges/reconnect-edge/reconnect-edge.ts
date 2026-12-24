import { Component, signal } from '@angular/core';
import {
  Panel,
  Wireloom,
  type Edge,
  type Node,
  type ReconnectEndEvent,
  type ReconnectEvent,
  type ReconnectStartEvent,
} from '@wireloom/core';
import { Controls } from '@wireloom/core/controls';

/**
 * Drag an end of an edge to another handle. Unlike in React Flow, `edgesReconnectable` is `false` by default, so
 * this flow switches it on, and `reconnectable` of an edge narrows it to one end. The two-way bound edges are
 * rewritten by the flow. In the events `handleType` is the end that stays.
 */
@Component({
  selector: 'app-reconnect-edge',
  imports: [Controls, Panel, Wireloom],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      edgesReconnectable
      snapToGrid
      fitView
      (reconnectStart)="started($event)"
      (reconnect)="reconnected($event)"
      (reconnectEnd)="ended($event)"
    >
      <wl-controls />
      <wl-panel position="bottom-center">
        <ol aria-label="Events">
          @for (line of log(); track $index) {
            <li>{{ line }}</li>
          }
        </ol>
      </wl-panel>
    </wire-loom>
  `,
  styles: `
    ol {
      margin: 0;
      font-size: 12px;
    }
  `,
})
export default class ReconnectEdge {
  protected readonly nodes = signal<Node[]>([
    { id: '1', type: 'input', data: { label: 'Node A' }, position: { x: 250, y: 0 } },
    { id: '2', data: { label: 'Node B' }, position: { x: 75, y: 0 } },
    { id: '3', data: { label: 'Node C' }, position: { x: 400, y: 100 } },
    { id: '4', data: { label: 'Node D' }, position: { x: -75, y: 100 } },
    { id: '5', data: { label: 'Node E' }, position: { x: 150, y: 100 } },
    { id: '6', data: { label: 'Node F' }, position: { x: 150, y: 250 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'e1-3', source: '1', target: '3', label: 'only the source moves', reconnectable: 'source' },
    { id: 'e2-4', source: '2', target: '4', label: 'only the target moves', reconnectable: 'target' },
    { id: 'e5-6', source: '5', target: '6', label: 'both ends move' },
  ]);
  protected readonly log = signal<string[]>([]);

  protected started({ edge, handleType }: ReconnectStartEvent): void {
    this.say(`start: ${edge.id}, the ${handleType} stays`);
  }

  protected reconnected({ oldEdge, newConnection }: ReconnectEvent): void {
    this.say(`reconnect: ${oldEdge.id} now from ${newConnection.source} to ${newConnection.target}`);
  }

  protected ended({ edge, handleType }: ReconnectEndEvent): void {
    this.say(`end: ${edge.id}, the ${handleType} stayed`);
  }

  private say(line: string): void {
    this.log.update((lines) => [...lines, line].slice(-4));
  }
}
