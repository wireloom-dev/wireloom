import { inject } from '@angular/core';
import { SelectionState } from '../contracts';

/** Whether anything is selected, for the commands that need a selection. In the injection context of the flow. */
export function hasSelection(): boolean {
  const { nodeIds, edgeIds } = inject(SelectionState);
  return nodeIds().length + edgeIds().length > 0;
}
