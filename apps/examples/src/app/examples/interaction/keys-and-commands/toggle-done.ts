import { injectFlow, type FlowCommand, type Node } from '@wireloom/core';

export type Task = Node<{ label: string; done: boolean }>;

/** A command of the application. `execute` runs in the injection context of the flow. */
export const toggleDone: FlowCommand<undefined, void> = {
  id: 'tasks.toggleDone',
  title: 'Toggle done',
  // With this an AI agent can call it too.
  tool: {
    description: 'Marks the selected tasks as done, or as not done.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
  execute: () => {
    const flow = injectFlow<Task>();
    flow.transact(() => {
      for (const { id, data } of flow.getSelectedNodes()) {
        const done = !data.done;
        flow.updateNode(id, { data: { ...data, done }, class: done ? 'done' : '' });
      }
    });
  },
};
