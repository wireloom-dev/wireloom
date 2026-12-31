import { Component, signal } from '@angular/core';
import { Panel } from '@wireloom/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** What an agent would send for each of these requests. */
const calls: readonly { readonly ask: string; readonly tool: string; readonly input: object }[] = [
  {
    ask: 'Put the nodes on a circle.',
    tool: 'flow_runCode',
    input: {
      code: `const nodes = flow.getNodes();
flow.setNodes(nodes.map((node, index) => {
  const angle = (index / nodes.length) * 2 * Math.PI;
  return { ...node, position: { x: 150 * Math.cos(angle), y: 150 * Math.sin(angle) } };
}));
return nodes.length + ' nodes moved';`,
    },
  },
  {
    ask: 'Take no more connections at "Pay".',
    tool: 'flow_setSettings',
    input: {
      options: { isValidConnection: { code: "({ target }) => target !== 'pay'" } },
    },
  },
  { ask: 'Make a mistake.', tool: 'flow_runCode', input: { code: 'return flow.noSuchThing()' } },
];

/** Buttons that call the tools of the flow around them, as an agent does. */
@Component({
  selector: 'app-code-calls',
  imports: [Panel],
  template: `
    <wl-panel position="top-left">
      @for (call of calls; track call.ask) {
        <button type="button" (click)="run(call.tool, call.input)">{{ call.ask }}</button>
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
      max-width: 260px;
      background: #fff;
      color: #111;
      font-size: 12px;
      overflow-wrap: anywhere;
    }
  `,
})
export class CodeCalls {
  private readonly tools = injectFlowTools();
  protected readonly calls = calls;
  protected readonly answer = signal('');

  protected async run(tool: string, input: object): Promise<void> {
    this.answer.set(JSON.stringify(await this.tools.call(tool, input)));
  }
}
