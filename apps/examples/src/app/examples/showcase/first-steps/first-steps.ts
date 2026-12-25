import { Component, ViewEncapsulation, computed, signal } from '@angular/core';
import { Panel, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';

const IDEAS = ['Name it', 'Test it with a friend', 'Write the guide', 'Celebrate'];

/** Two signals and one element. The buttons change the signals, and the flow follows; you drag, and they follow. */
@Component({
  selector: 'app-first-steps',
  imports: [Background, Controls, Panel, Wireloom],
  template: `
    <div class="show first-steps">
      <wire-loom fitView [fitViewOptions]="{ maxZoom: 1.3, padding: 0.25 }" [(nodes)]="nodes" [(edges)]="edges">
        <wl-background />
        <wl-controls />
        <wl-panel position="top-left">
          <div class="bar">
            <button type="button" class="go" (click)="add()">Add a step</button>
            <button type="button" [disabled]="nodes().length === 0" (click)="takeAway()">Take one away</button>
            <span>{{ summary() }}</span>
          </div>
        </wl-panel>
      </wire-loom>
    </div>
  `,
  styleUrls: ['../showcase.css', './first-steps.css'],
  encapsulation: ViewEncapsulation.None,
})
export default class FirstSteps {
  protected readonly nodes = signal<Node[]>([
    { id: '1', position: { x: 160, y: 0 }, data: { label: 'An idea' } },
    { id: '2', position: { x: 0, y: 120 }, data: { label: 'Sketch it' } },
    { id: '3', position: { x: 320, y: 120 }, data: { label: 'Ask somebody' } },
    { id: '4', position: { x: 160, y: 240 }, data: { label: 'Build it' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: '1-2', source: '1', target: '2' },
    { id: '1-3', source: '1', target: '3' },
    { id: '2-4', source: '2', target: '4' },
    { id: '3-4', source: '3', target: '4', animated: true },
  ]);
  protected readonly summary = computed(
    () => `${String(this.nodes().length)} steps, ${String(this.edges().length)} edges`,
  );
  private count = 4;

  protected add(): void {
    const last = this.nodes().at(-1);
    const id = String(++this.count);
    const position = last ? { x: last.position.x, y: last.position.y + 120 } : { x: 0, y: 0 };
    const label = IDEAS[(this.count - 5) % IDEAS.length];
    this.nodes.update((nodes) => [...nodes, { id, position, data: { label } }]);
    if (last) this.edges.update((edges) => [...edges, { id: `${last.id}-${id}`, source: last.id, target: id }]);
  }

  protected takeAway(): void {
    const last = this.nodes().at(-1)?.id;
    this.nodes.update((nodes) => nodes.slice(0, -1));
    this.edges.update((edges) => edges.filter(({ source, target }) => source !== last && target !== last));
  }
}
