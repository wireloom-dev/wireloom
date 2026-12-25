import type { Connection, XYPosition } from '@wireloom/kernel';

/** What the user did, with what the agent is told about it: plain values and nothing else. */
export type FlowAction =
  | { readonly name: 'nodeClick'; readonly context: { readonly nodeId: string } }
  | {
      readonly name: 'connect';
      readonly context: {
        readonly source: string;
        readonly target: string;
        readonly sourceHandle?: string;
        readonly targetHandle?: string;
      };
    }
  | {
      readonly name: 'selectionChange';
      readonly context: { readonly nodeIds: readonly string[]; readonly edgeIds: readonly string[] };
    }
  | {
      readonly name: 'nodeMove';
      readonly context: { readonly nodes: readonly { readonly id: string; readonly x: number; readonly y: number }[] };
    };

/** The names of what the user can do. */
export type FlowActionName = FlowAction['name'];

/**
 * The action of a connection.
 *
 * @param connection - what the user has connected
 */
export function connectAction({ source, target, sourceHandle, targetHandle }: Connection): FlowAction {
  return {
    name: 'connect',
    context: { source, target, ...(sourceHandle && { sourceHandle }), ...(targetHandle && { targetHandle }) },
  };
}

/**
 * The action of a move.
 *
 * @param places - where the nodes are now
 */
export function moveAction(places: ReadonlyMap<string, XYPosition>): FlowAction {
  return { name: 'nodeMove', context: { nodes: [...places].map(([id, { x, y }]) => ({ id, x, y })) } };
}

/**
 * Puts what the user did beside what the agent has asked for. The words of the agent stay as they are, so a name it
 * uses itself keeps its meaning.
 *
 * @param asked - the context the agent has written, resolved
 * @param action - what the user did
 */
export function contextOf(asked: unknown, action: FlowAction): Record<string, unknown> {
  return { ...action.context, ...(typeof asked === 'object' && !Array.isArray(asked) ? asked : undefined) };
}
