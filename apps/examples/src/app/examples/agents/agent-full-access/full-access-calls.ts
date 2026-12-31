import { Component, signal } from '@angular/core';
import { Panel } from '@wireloom/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

const picture = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="tomato"/></svg>',
)}") no-repeat 8px center / 16px, white`;

/** What an agent would send for each of these requests. */
const calls: readonly { readonly ask: string; readonly tool: string; readonly input: object }[] = [
  { ask: 'Draw the edges with WebGL.', tool: 'flow_setSettings', input: { options: { edgeRenderer: 'webgl' } } },
  { ask: 'Draw them on a canvas.', tool: 'flow_setSettings', input: { options: { edgeRenderer: 'canvas' } } },
  { ask: 'Back to SVG.', tool: 'flow_setSettings', input: { options: { edgeRenderer: 'svg' } } },
  {
    ask: 'Put a picture on "Pay" and keep it in place.',
    tool: 'graph_updateNodes',
    input: {
      nodes: [{ id: 'pay', style: { background: picture }, class: 'is-pinned', draggable: false }],
    },
  },
  {
    ask: 'Only allow connections to "Pack".',
    tool: 'flow_setSettings',
    input: { options: { isValidConnection: 'toPackOnly' } },
  },
  {
    ask: 'Run a script on a click.',
    tool: 'graph_updateNodes',
    input: { nodes: [{ id: 'pay', domAttributes: { onclick: 'alert(1)' } }] },
  },
];

/** Buttons that call the tools of the flow around them, as an agent does. */
@Component({
  selector: 'app-full-access-calls',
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
export class FullAccessCalls {
  private readonly tools = injectFlowTools();
  protected readonly calls = calls;
  protected readonly answer = signal('');

  protected async run(tool: string, input: object): Promise<void> {
    this.answer.set(JSON.stringify(await this.tools.call(tool, input)));
  }
}
