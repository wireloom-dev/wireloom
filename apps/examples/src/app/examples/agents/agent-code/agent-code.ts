import { Component, inject, signal } from '@angular/core';
import { Wireloom, provideWireloom, type Edge, type Node } from '@wireloom/core';
import { withAgentSettings } from '@wireloom/core/agent-settings';
import { withAgentCode } from '@wireloom/primitives/agent-code';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { AskUser, Questions } from '../ask-user';
import { CodeCalls } from './code-calls';

/** An agent that writes JavaScript. The user sees the code before it runs. */
@Component({
  selector: 'app-agent-code',
  imports: [AskUser, CodeCalls, Wireloom],
  providers: [
    Questions,
    provideWireloom(
      withAgentTools({ confirm: (call) => inject(Questions).ask(call) }),
      withAgentSettings(),
      withAgentCode(),
    ),
  ],
  template: `
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" fitView [fitViewOptions]="{ maxZoom: 1 }">
      <app-code-calls />
    </wire-loom>
    <app-ask-user />
  `,
})
export default class AgentCode {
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
