import type { Signal } from '@angular/core';
import type { ElementRegistry } from '../contracts';
import type { Unregister } from '../types';

/**
 * The nodes that have a `wlDragHandle`, by flow. The registry of the flow stands for it: a directive in a
 * node can inject that one, and it goes with the flow.
 */
const handles = new WeakMap<ElementRegistry, Set<{ readonly nodeId: Signal<string> }>>();

/**
 * Notes that a node has a drag handle.
 *
 * @param flow - the registry of the flow
 * @param nodeId - the node, which can get another id
 */
export function addDragHandle(flow: ElementRegistry, nodeId: Signal<string>): Unregister {
  const entry = { nodeId };
  const known = handles.get(flow) ?? new Set();
  handles.set(flow, known.add(entry));
  return () => known.delete(entry);
}

/** Whether a node has a drag handle, so that the rest of it does not drag it. */
export function hasDragHandle(flow: ElementRegistry, id: string): boolean {
  for (const { nodeId } of handles.get(flow) ?? []) if (nodeId() === id) return true;
  return false;
}
