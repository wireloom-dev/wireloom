import { inject } from '@angular/core';
import { FlowDeletion, FlowTransactions, SelectionState } from '../contracts';
import type { FlowCommand, FlowCommandInput, FlowCommandResult } from '../types';

type DeleteCommand = FlowCommand<FlowCommandInput<'selection.delete'>, FlowCommandResult<'selection.delete'>>;

const ids = { type: 'array', items: { type: 'string' } } as const;
const toId = ({ id }: { readonly id: string }): string => id;

/** What the delete key runs. */
export const deleteSelection: DeleteCommand = {
  id: 'selection.delete',
  execute: async () => {
    const selection = inject(SelectionState);
    const deletion = inject(FlowDeletion);
    const nodes = selection.nodeIds().map((id) => ({ id }));
    const edges = selection.edgeIds().map((id) => ({ id }));
    // The origin goes to the deletion with the transaction that is open around it.
    const { deletedNodes, deletedEdges } = await inject(FlowTransactions).transact(
      () => deletion.deleteElements({ nodes, edges }),
      { origin: 'user', label: 'delete' },
    );
    // Also when a selected node that cannot be deleted is left.
    if (deletedNodes.length + deletedEdges.length > 0) selection.setBoxActive(false);
    return { nodes: deletedNodes.map(toId), edges: deletedEdges.map(toId) };
  },
  canExecute: () => {
    const { nodeIds, edgeIds } = inject(SelectionState);
    return nodeIds().length + edgeIds().length > 0;
  },
  tool: {
    title: 'Delete the selection',
    description:
      'Deletes the selected nodes and edges, the children of a deleted node and every edge connected to a deleted ' +
      'node. Elements the application has marked as not deletable stay, and the application may refuse the deletion ' +
      'or reduce it. It can run only while something is selected, takes no input, and returns the ids of the nodes ' +
      'and edges that were deleted; both lists are empty when nothing was.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: { type: 'object', properties: { nodes: ids, edges: ids }, required: ['nodes', 'edges'] },
    readOnly: false,
    consequential: true,
    untrustedContent: false,
  },
};
