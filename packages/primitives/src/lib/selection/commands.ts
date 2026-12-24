import { inject } from '@angular/core';
import { SelectionState } from '../contracts';
import type { FlowCommand } from '../types';

export const selectAllElements: FlowCommand<undefined, undefined> = {
  id: 'selection.selectAll',
  title: 'Select everything',
  execute: () => {
    inject(SelectionState).selectAll();
    return undefined;
  },
};

export const clearSelectedElements: FlowCommand<undefined, undefined> = {
  id: 'selection.clear',
  title: 'Clear the selection',
  execute: () => {
    inject(SelectionState).clear();
    return undefined;
  },
  canExecute: () => {
    const { nodeIds, edgeIds } = inject(SelectionState);
    return nodeIds().length + edgeIds().length > 0;
  },
};
