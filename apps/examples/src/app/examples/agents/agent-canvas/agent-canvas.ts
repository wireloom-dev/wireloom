import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { CanvasCalls } from './canvas-calls';

/** The template has only nodes and edges. An agent adds the background, the minimap and the controls, and sets the rest. */
@Component({
  selector: 'app-agent-canvas',
  imports: [CanvasCalls, Wireloom],
  providers: [provideWireloom(withAgentTools(), withAgentSettings())],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <app-canvas-calls />
    </wire-loom>
  `,
})
export default class AgentCanvas {
  protected readonly nodes = signal<Node[]>([
    { id: 'order', data: { label: 'Order' }, position: { x: 0, y: 0 } },
    { id: 'pay', data: { label: 'Pay' }, position: { x: 200, y: 100 } },
    { id: 'pack', data: { label: 'Pack' }, position: { x: 0, y: 200 } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'order-pay', source: 'order', target: 'pay' },
    { id: 'pay-pack', source: 'pay', target: 'pack' },
  ]);
}
