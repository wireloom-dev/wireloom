import type { EdgeChange, NodeChange, TransactionChanges } from '@wireloom/kernel';
import { markKey } from './marks';

/** The fields that say what is collapsed and what is inside of it. */
const decisive: ReadonlySet<string> = new Set(['id', 'parentId', 'hidden', 'data', 'source', 'target']);

const isDecisive = (change: NodeChange | EdgeChange): boolean => {
  switch (change.type) {
    case 'add':
    case 'remove':
    case 'replace':
      return true;
    case 'data':
      return change.replace === true || markKey in change.data;
    case 'update':
      return [...Object.keys(change.item), ...(change.unset ?? [])].some((field) => decisive.has(field));
    default:
      return false;
  }
};

/** Whether changes may touch what is collapsed. A drag, a selection and a measurement do not, and they are frequent. */
export const touchesGroups = ({ nodeChanges, edgeChanges }: TransactionChanges): boolean =>
  nodeChanges.some(isDecisive) || edgeChanges.some(isDecisive);

/** The nodes that a drag lets go with these changes. */
export const droppedNodes = ({ nodeChanges }: TransactionChanges): string[] =>
  nodeChanges.flatMap((change) => (change.type === 'position' && change.dragging === false ? [change.id] : []));
