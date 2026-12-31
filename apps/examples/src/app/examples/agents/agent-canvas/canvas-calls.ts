import { Component, signal } from '@angular/core';
import { Panel } from '@wireloom/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** What an agent would send for each of these requests. No model is needed to see what the tool does. */
const calls: readonly { readonly ask: string; readonly input: object }[] = [
  {
    ask: 'Make it look like a blueprint.',
    input: {
      options: {
        forceColorMode: 'dark',
        defaultEdgeOptions: { type: 'step', style: { stroke: '#9cc9ff', strokeWidth: 2 } },
      },
      backgrounds: [
        { id: 'fine', variant: 'lines', gap: 20, color: '#1c4a80', bgColor: '#0b2f5b' },
        { id: 'coarse', variant: 'lines', gap: 100, color: '#3a72b4', bgColor: 'transparent' },
      ],
    },
  },
  {
    ask: 'Add a minimap and zoom buttons.',
    input: {
      minimap: { position: 'top-right', width: 160, height: 110, nodeColor: '#ff6b4f', pannable: true },
      controls: { orientation: 'horizontal' },
    },
  },
  { ask: 'Snap to a grid of 50.', input: { options: { snapToGrid: true, snapGrid: [50, 50] } } },
  { ask: 'Put it back.', input: { reset: ['all'] } },
];

/** Buttons that call the tool of the flow around them, as an agent does. */
@Component({
  selector: 'app-canvas-calls',
  imports: [Panel],
  template: `
    <wl-panel position="top-left">
      @for (call of calls; track call.ask) {
        <button type="button" (click)="run(call.input)">{{ call.ask }}</button>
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
export class CanvasCalls {
  private readonly tools = injectFlowTools();
  protected readonly calls = calls;
  protected readonly answer = signal('');

  protected async run(input: object): Promise<void> {
    this.answer.set(JSON.stringify(await this.tools.call('flow_setSettings', input)));
  }
}
