import type { Edge, JsonSchema, Node, ValidationResult, Viewport } from '../model/index.js';
import { notImplemented } from '../model/stub.js';

const todo = (): never => notImplemented('WP-031');

/** The JSON Schemas of the data model, by type name. */
export const modelSchemas: (
  name: 'Node' | 'Edge' | 'Connection' | 'Viewport' | 'XYPosition' | 'Rect' | 'FitViewOptions' | 'FlowDocument',
) => JsonSchema = todo;
/** Checks untrusted input against a schema and applies defaults. */
export const validateInput: (schema: JsonSchema, value: unknown) => ValidationResult = todo;
/** A compact, deterministic description of a flow, as text for a model. WP-031 names the options. */
export const describeFlow: (
  document: { nodes: readonly Node[]; edges: readonly Edge[]; viewport?: Viewport },
  options?: unknown,
) => string = todo;
