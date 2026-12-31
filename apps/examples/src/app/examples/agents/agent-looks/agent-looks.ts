import { Component, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { AgentCalls } from './agent-calls';
import { StepNode, iconNames } from './step-node';

const box = { background: '#fff', color: '#1a2b3c', border: '1px solid #8aa0b4', borderRadius: 8 };

/** An agent changes colours, icons, lines and arrow heads, with the tools of `withAgentTools()`. */
@Component({
  selector: 'app-agent-looks',
  imports: [AgentCalls, Wireloom],
  providers: [
    provideWireloom(
      withAgentTools({
        types: {
          nodes: {
            step: {
              description: 'A step of an order, with an icon in front of its label.',
              data: {
                type: 'object',
                properties: {
                  label: { type: 'string', description: 'The name of the step.' },
                  icon: { type: 'string', enum: iconNames, description: 'The icon, box by default.' },
                },
                required: ['label'],
              },
            },
          },
        },
      }),
    ),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <app-agent-calls />
    </wire-loom>
  `,
})
export default class AgentLooks {
  protected readonly nodeTypes = { step: StepNode };
  protected readonly nodes = signal<Node[]>([
    { id: 'order', type: 'step', data: { label: 'Order', icon: 'cart' }, position: { x: 0, y: 0 }, style: box },
    { id: 'pay', type: 'step', data: { label: 'Pay', icon: 'card' }, position: { x: 200, y: 0 }, style: box },
    { id: 'pack', type: 'step', data: { label: 'Pack' }, position: { x: 400, y: 0 }, style: box },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'order-pay', source: 'order', target: 'pay' },
    { id: 'pay-pack', source: 'pay', target: 'pack' },
  ]);
}
