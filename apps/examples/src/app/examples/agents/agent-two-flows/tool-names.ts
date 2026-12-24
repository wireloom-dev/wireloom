import { Component, computed } from '@angular/core';
import { injectFlowTools } from '@wireloom/primitives/agent-tools';

/** Lists the tools of the flow around it. A button calls the one that adds a node. */
@Component({
  selector: 'app-tool-names',
  template: `
    <ul>
      @for (tool of tools(); track tool.name) {
        <li>
          <code>{{ tool.name }}</code>
        </li>
      }
    </ul>
    @if (add(); as name) {
      <button type="button" (click)="run(name)">Call {{ name }}</button>
    }
  `,
})
export class ToolNames {
  private readonly flowTools = injectFlowTools();
  protected readonly tools = this.flowTools.tools;
  protected readonly add = computed(() => this.tools().find(({ command }) => command === 'graph.addNodes')?.name);

  protected async run(name: string): Promise<void> {
    await this.flowTools.call(name, { nodes: [{ data: { label: 'From an agent' } }] });
  }
}
