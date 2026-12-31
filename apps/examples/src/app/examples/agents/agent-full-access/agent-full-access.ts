import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { provideWebglEdgeLayer } from '@wireloom/renderers/webgl';
import { FullAccessCalls } from './full-access-calls';

/** An agent that may change everything a developer can. The application names the functions it can choose from. */
@Component({
  selector: 'app-agent-full-access',
  imports: [FullAccessCalls, Wireloom],
  providers: [
    provideWireloom(
      withAgentTools({
        access: 'full',
        functions: {
          isValidConnection: {
            toPackOnly: { description: 'Only connections to "pack".', run: ({ target }) => target === 'pack' },
          },
        },
        // This page has only harmless changes. Ask the user in your application.
        confirm: () => true,
      }),
      withAgentSettings(),
    ),
    provideWebglEdgeLayer({ renderer: 'svg' }),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <app-full-access-calls />
    </wire-loom>
  `,
})
export default class AgentFullAccess {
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
