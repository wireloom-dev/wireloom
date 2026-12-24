import { Component, signal } from '@angular/core';
import {
  Wireloom,
  injectFlow,
  provideFlowCommand,
  provideWireloom,
  withKeymap,
  type FlowCommand,
  type Node,
} from '@wireloom/core';

export const duplicate: FlowCommand<undefined, { added: string[] }> = {
  id: 'nodes.duplicate',
  title: 'Duplicate',
  tool: {
    description: 'Copies the selected nodes. Returns the ids of the copies.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
  // Runs in the injection context of the flow.
  execute: () => {
    const flow = injectFlow();
    const copies = flow.getSelectedNodes().map((node) => ({
      ...node,
      id: `${node.id}-copy-${String(flow.getNodes().length)}`,
      position: { x: node.position.x + 40, y: node.position.y + 40 },
      selected: false,
    }));
    flow.addNodes(copies);
    return { added: copies.map((node) => node.id) };
  },
};

@Component({
  selector: 'app-duplicating-editor',
  imports: [Wireloom],
  providers: [
    provideFlowCommand(duplicate),
    // `Mod` is Command on macOS and Control elsewhere. `null` removes a binding.
    provideWireloom(withKeymap({ 'Mod+d': 'nodes.duplicate', Backspace: null, Delete: 'selection.delete' })),
  ],
  template: `<wire-loom [(nodes)]="nodes" />`,
})
export class DuplicatingEditor {
  protected readonly nodes = signal<Node[]>([{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'Pick me' } }]);
}
