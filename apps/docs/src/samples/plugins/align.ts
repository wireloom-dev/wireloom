import { injectFlow, provideFlowCommand, withKeymap, type FlowCommand, type WireloomFeature } from '@wireloom/core';

interface Alignment {
  readonly side: 'left' | 'top';
}

/** Moves the selected nodes to one line. */
const align: FlowCommand<Alignment | undefined, { readonly moved: number }> = {
  id: 'nodes.align',
  title: 'Align',
  // With this an agent can call it. The input is checked against the schema before `execute` sees it.
  tool: {
    description: 'Moves the selected nodes so that their left or top sides are on one line.',
    inputSchema: {
      type: 'object',
      properties: { side: { enum: ['left', 'top'], description: 'Which sides meet.' } },
      required: ['side'],
      additionalProperties: false,
    },
  },
  // Runs in the injection context of the flow. A key passes no input.
  execute: ({ side } = { side: 'left' }) => {
    const flow = injectFlow();
    const nodes = flow.getSelectedNodes();
    const axis = side === 'left' ? 'x' : 'y';
    const line = Math.min(...nodes.map(({ position }) => position[axis]));
    flow.transact(
      () => {
        for (const { id, position } of nodes) flow.updateNode(id, { position: { ...position, [axis]: line } });
      },
      { label: 'align' },
    );
    return { moved: nodes.length };
  },
};

/** The command and its key, for `provideWireloom()`. */
export const withAlignment = (): WireloomFeature => ({
  providers: [provideFlowCommand(align), ...withKeymap({ 'Shift+l': 'nodes.align' }).providers],
});
