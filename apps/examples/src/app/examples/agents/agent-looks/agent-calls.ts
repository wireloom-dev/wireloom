import { Component, signal } from '@angular/core';
import { Panel } from '@wireloom/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

interface Call {
  /** What somebody would ask the agent. */
  readonly ask: string;
  readonly tool: string;
  readonly input: object;
}

/** What an agent would call for each of these requests. No model is needed to see what the tools do. */
const calls: readonly Call[] = [
  {
    ask: 'Payment has failed. Show it.',
    tool: 'graph_patch',
    input: {
      update: {
        nodes: [{ id: 'pay', data: { icon: 'warning' }, style: { background: '#fde8e8', borderColor: '#c81e1e' } }],
        edges: [
          {
            id: 'pay-pack',
            label: 'blocked',
            style: { stroke: '#c81e1e', strokeWidth: 2, strokeDasharray: '6 4' },
            labelStyle: { fill: '#c81e1e' },
            markerEnd: { type: 'arrowclosed', color: '#c81e1e' },
          },
        ],
      },
    },
  },
  {
    ask: 'Add the delivery, in green.',
    tool: 'graph_patch',
    input: {
      add: {
        nodes: [
          {
            id: 'deliver',
            type: 'step',
            data: { label: 'Deliver', icon: 'truck' },
            position: { x: 400, y: 100 },
            style: { background: '#e3f6e8', color: '#14532d', border: '2px solid #15803d', borderRadius: 24 },
          },
        ],
        edges: [{ id: 'pay-deliver', source: 'pay', target: 'deliver', type: 'smoothstep', animated: true }],
      },
    },
  },
  {
    ask: 'Use a picture from another server.',
    tool: 'graph_updateNodes',
    input: { nodes: [{ id: 'order', style: { background: 'url(https://example.com/picture.png)' } }] },
  },
];

/** Buttons that call the tools of the flow around them, as an agent does. */
@Component({
  selector: 'app-agent-calls',
  imports: [Panel],
  template: `
    <wl-panel position="top-left">
      @for (call of calls; track call.ask) {
        <button type="button" (click)="run(call)">{{ call.ask }}</button>
      }
      <output>{{ answer() }}</output>
    </wl-panel>
  `,
  styles: `
    button,
    output {
      display: block;
      margin-bottom: 4px;
    }
    output {
      max-width: 300px;
      background: #fff;
      color: #111;
      font-size: 12px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class AgentCalls {
  private readonly tools = injectFlowTools();
  protected readonly calls = calls;
  protected readonly answer = signal('');

  protected async run({ tool, input }: Call): Promise<void> {
    this.answer.set(JSON.stringify(await this.tools.call(tool, input), null, 2));
  }
}
