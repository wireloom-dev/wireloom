import type { HandleType } from './handles.js';

/**
 * The messages of every error and warning. 001 to 016 are upstream's, with the names of this library
 * where upstream names its own components; 101 and up are conditions only this library can report.
 */
export const errorMessages = {
  error001: (): string => 'Seems like you have not used wl-flow-provider as an ancestor.',
  error002: (): string =>
    "It looks like you've created a new nodeTypes or edgeTypes object. If this wasn't on purpose please define the nodeTypes/edgeTypes outside of the component or memoize them.",
  error003: (nodeType: string): string => `Node type "${nodeType}" not found. Using fallback type "default".`,
  error004: (): string => 'The parent container needs a width and a height to render the graph.',
  error005: (): string => 'Only child nodes can use a parent extent.',
  error006: (): string => "Can't create edge. An edge needs a source and a target.",
  error007: (id: string): string => `The old edge with id=${id} does not exist.`,
  error008: (
    handleType: HandleType,
    { id, sourceHandle, targetHandle }: { id: string; sourceHandle: string | null; targetHandle: string | null },
  ): string =>
    `Couldn't create edge for ${handleType} handle id: "${String(
      handleType === 'source' ? sourceHandle : targetHandle,
    )}", edge id: ${id}.`,
  error009: (type: string): string => `Marker type "${type}" doesn't exist.`,
  error010: (): string => 'Handle: No node id found. Make sure to only use a Handle inside a custom Node.',
  error011: (edgeType: string): string => `Edge type "${edgeType}" not found. Using fallback type "default".`,
  error012: (id: string): string =>
    `Node with id "${id}" does not exist, it may have been removed. This can happen when a node is deleted before the "onNodeClick" handler is called.`,
  error013: (): string =>
    "It seems that you haven't loaded the styles. Please import '@wireloom/core/styles/style.css' or base.css, or '@wireloom/primitives/styles/primitives.css' for a headless flow, to make sure everything is working properly.",
  error014: (): string =>
    'injectNodeConnections: No node ID found. Call injectNodeConnections inside a custom Node or provide a node ID.',
  error015: (): string =>
    'It seems that you are trying to drag a node that is not initialized. Please use onNodesChange as explained in the docs.',
  error016: (id: string): string =>
    `Edge with id "${id}" does not exist, it may have been removed. This can happen when an edge is deleted before the "onEdgeClick" handler is called.`,
  error101: (kind: 'node' | 'edge', id: string): string => `Duplicate ${kind} id "${id}".`,
  error102: (kind: 'node' | 'edge', id: string): string => `The ${kind} "${id}" is defined by two sources.`,
  error103: (ids: readonly string[]): string => `Cycle in the parent chain: ${ids.join(' -> ')}.`,
  error104: (id: string, parentId: string): string => `The parent "${parentId}" of node "${id}" does not exist.`,
  error105: (id: string, parentId: string): string => `Node "${id}" is listed before its parent "${parentId}".`,
};

/** The number of an error, as `OnError` receives it. */
export type ErrorCode = keyof typeof errorMessages extends `error${infer Code}` ? Code : never;
