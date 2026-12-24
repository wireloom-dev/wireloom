import { Component } from '@angular/core';
import { Panel, Wireloom, injectFlow, injectNodes, provideFlow, type Node } from '@wireloom/core';

type Step = Node<{ label: string }>;

@Component({
  selector: 'app-rename-nodes',
  imports: [Panel, Wireloom],
  // This component is outside its own flow, so it provides the flow to reach it with `injectFlow()`.
  providers: [provideFlow()],
  template: `
    <wire-loom [defaultNodes]="initialNodes" fitView>
      <wl-panel position="top-left">
        <button type="button" (click)="number()">Number the {{ nodes().length }} steps</button>
      </wl-panel>
    </wire-loom>
  `,
})
export class RenameNodes {
  private readonly flow = injectFlow<Step>();

  protected readonly nodes = injectNodes<Step>();
  protected readonly initialNodes: Step[] = [
    { id: 'draft', position: { x: 0, y: 0 }, data: { label: 'Draft' } },
    { id: 'review', position: { x: 0, y: 120 }, data: { label: 'Review' } },
  ];

  protected number(): void {
    // One transaction: one changeset for the application, one step for undo.
    this.flow.transact(() => {
      this.nodes().forEach(({ id, data }, index) => {
        this.flow.updateNodeData(id, { label: `${String(index + 1)}. ${data.label}` });
      });
    });
  }
}
