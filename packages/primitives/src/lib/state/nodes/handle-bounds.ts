import type { HandleBounds, NodeHandle, NodeHandleBounds } from '@wireloom/kernel';
import { shallowEqual } from '../../utils/shallow-equal';

/** The handles an application declares on a node, as the measurer would report them. Upstream's `parseHandles`. */
export function toHandleBounds(nodeId: string, handles: readonly NodeHandle[]): NodeHandleBounds {
  const bounds = handles.map((handle): HandleBounds => ({
    ...handle,
    id: handle.id ?? null,
    nodeId,
    width: handle.width ?? 1,
    height: handle.height ?? 1,
  }));
  return {
    source: bounds.filter(({ type }) => type === 'source'),
    target: bounds.filter(({ type }) => type === 'target'),
  };
}

const sameList = (a: readonly HandleBounds[] | null, b: readonly HandleBounds[] | null): boolean =>
  a === b || (a?.length === b?.length && (a ?? []).every((handle, index) => shallowEqual(handle, b?.[index])));

/** Whether two measurements found the same handles in the same places. */
export const sameHandleBounds = (a: NodeHandleBounds | undefined, b: NodeHandleBounds): boolean =>
  a !== undefined && sameList(a.source, b.source) && sameList(a.target, b.target);
