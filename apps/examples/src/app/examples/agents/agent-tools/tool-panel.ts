import { Component, computed, linkedSignal, signal } from '@angular/core';
import type { FlowTool } from '@wireloom/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** What a tool may be called with, to start from. Another tool starts with an empty input. */
const samples: Readonly<Record<string, object>> = {
  graph_addNodes: { nodes: [{ id: 'review', data: { label: 'Review' } }] },
  graph_addEdges: { edges: [{ source: 'build', target: 'review' }] },
  graph_moveNodes: { nodes: [{ id: 'plan', x: 200, y: 0 }] },
  graph_remove: { nodes: ['test'] },
  graph_find: { search: 'build' },
};

/** Lists the tools an agent finds in the flow around it, and calls one as an agent does. */
@Component({
  selector: 'app-tool-panel',
  template: `
    <label>
      Tool
      <select #name (change)="selected.set(name.value)">
        @for (tool of tools(); track tool.name) {
          <option [value]="tool.name" [selected]="tool.name === current()?.name">{{ tool.name }}</option>
        }
      </select>
    </label>
    @if (current(); as tool) {
      <p>{{ tool.description }}</p>
      <p>
        {{ tool.readOnly ? 'Changes nothing.' : 'Changes the flow.' }}
        {{ tool.consequential ? 'Asks you first.' : '' }}
        {{ tool.untrustedContent ? 'Returns texts of the diagram.' : '' }}
      </p>
      <label>
        Input
        <textarea #input rows="6" [value]="text()" (input)="text.set(input.value)"></textarea>
      </label>
      <button type="button" (click)="run(tool)">Run</button>
    }
    <output>{{ answer() }}</output>
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      width: 280px;
      max-height: 80vh;
      overflow: auto;
      padding: 8px;
      background: #fff;
      color: #111;
      font-size: 12px;
    }
    select,
    textarea {
      display: block;
      box-sizing: border-box;
      width: 100%;
    }
    output {
      display: block;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class ToolPanel {
  private readonly flowTools = injectFlowTools();
  protected readonly tools = this.flowTools.tools;
  protected readonly selected = signal('graph_describe');
  /** The tool that was chosen, while it is there. */
  protected readonly current = computed(
    () => this.tools().find(({ name }) => name === this.selected()) ?? this.tools()[0],
  );
  protected readonly text = linkedSignal(() => JSON.stringify(samples[this.current()?.name ?? ''] ?? {}, null, 2));
  protected readonly answer = signal('');

  protected async run({ name }: FlowTool): Promise<void> {
    // The input may be JSON text. The flow checks it, and says what is wrong with it.
    this.answer.set(JSON.stringify(await this.flowTools.call(name, this.text()), null, 2));
  }
}
