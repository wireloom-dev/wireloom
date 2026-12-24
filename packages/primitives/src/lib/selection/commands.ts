import { inject } from '@angular/core';
import { SelectionState } from '../contracts';
import type { FlowCommand } from '../types';

const tool = {
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  readOnly: false,
  consequential: false,
  untrustedContent: false,
} as const;

export const selectAllElements: FlowCommand<undefined, undefined> = {
  id: 'selection.selectAll',
  execute: () => {
    inject(SelectionState).selectAll();
    return undefined;
  },
  tool: {
    title: 'Select everything',
    description:
      'Selects every node and every edge of the diagram that is shown and can be selected. What is selected already ' +
      'stays selected. It changes only the selection, not the content of the diagram, and returns nothing.',
    ...tool,
  },
};

export const clearSelectedElements: FlowCommand<undefined, undefined> = {
  id: 'selection.clear',
  execute: () => {
    inject(SelectionState).clear();
    return undefined;
  },
  canExecute: () => {
    const { nodeIds, edgeIds } = inject(SelectionState);
    return nodeIds().length + edgeIds().length > 0;
  },
  tool: {
    title: 'Clear the selection',
    description:
      'Deselects every node and every edge. It deletes nothing and changes only the selection. It can run only while ' +
      'something is selected, and returns nothing.',
    ...tool,
  },
};
