import type { Edge, Node, Viewport } from '../model/index.js';
import { notImplemented } from '../model/stub.js';

// The schema, issue, result and refusal types are frozen by WP-001; until then these are `unknown`.
const todo = (): never => notImplemented('WP-031');

/** The JSON Schemas of the data model, by type name. */
export const modelSchemas: (
  name: 'Node' | 'Edge' | 'Connection' | 'Viewport' | 'XYPosition' | 'Rect' | 'FitViewOptions' | 'FlowDocument',
) => unknown = todo;
/** Checks untrusted input against a schema and applies defaults. */
export const validateInput: (schema: unknown, value: unknown) => unknown = todo;
/** A compact, deterministic description of a flow. */
export const describeFlow: (
  document: { nodes: readonly Node[]; edges: readonly Edge[]; viewport?: Viewport },
  options?: unknown,
) => unknown = todo;
