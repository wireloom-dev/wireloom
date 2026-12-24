import { injectFlow, type FlowCommand } from '@wireloom/core';
import type { ContextMenuTarget } from '@wireloom/plugins/context-menu';

/** A menu gives a command what was right-clicked. A key gives it nothing, and then it takes the selection. */
function aimedAt(target: ContextMenuTarget | undefined): { nodes: string[]; edges: string[] } {
  if (target) return target;
  const flow = injectFlow();
  return { nodes: flow.getSelectedNodes().map(({ id }) => id), edges: flow.getSelectedEdges().map(({ id }) => id) };
}

export const duplicate: FlowCommand<ContextMenuTarget | undefined, void> = {
  id: 'tasks.duplicate',
  execute: (target) => {
    const flow = injectFlow();
    for (const id of aimedAt(target).nodes) {
      const node = flow.getNode(id);
      if (!node) continue;
      const position = { x: node.position.x + 30, y: node.position.y + 60 };
      let copy = `${id}-copy`;
      while (flow.getNode(copy)) copy += '-copy';
      flow.addNodes({ ...node, id: copy, position, selected: false });
    }
  },
};

export const remove: FlowCommand<ContextMenuTarget | undefined, void> = {
  id: 'tasks.remove',
  execute: (target) => {
    const { nodes, edges } = aimedAt(target);
    void injectFlow().deleteElements({ nodes: nodes.map((id) => ({ id })), edges: edges.map((id) => ({ id })) });
  },
};

export const addHere: FlowCommand<ContextMenuTarget, void> = {
  id: 'tasks.add',
  execute: ({ position }) => {
    const flow = injectFlow();
    const id = `new-${String(flow.getNodes().length)}`;
    flow.addNodes({ id, position, data: { label: 'New step' } });
  },
};
