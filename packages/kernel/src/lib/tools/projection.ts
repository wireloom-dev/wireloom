/* What of a diagram an agent may see. */
import type { Edge, JsonSchema, JsonValue, Node } from '../model/index.js';
import { modelSchemas } from './model-schemas.js';
import { copyPlain, noLimits, toPointer } from './plain.js';

/**
 * Decides which fields of a node and an edge leave the application. Each function gets the element as it
 * is in the document, must not change it, and returns the fields to show as plain data.
 *
 * @example
 * ```ts
 * const projection: FlowProjection = {
 *   node: ({ id, type, position, data }) => ({ id, type, position, data: { label: data['label'] } }),
 * };
 * ```
 */
export type FlowProjection = Readonly<{
  node?: ((node: Node) => object) | undefined;
  edge?: ((edge: Edge) => object) | undefined;
}>;

/** An element as an agent sees it. */
export type ProjectedElement = Readonly<Record<string, JsonValue>>;

const namesOf = ({ properties = {} }: JsonSchema): ReadonlySet<string> => new Set(Object.keys(properties));
const nodeFields = namesOf(modelSchemas.Node);
const edgeFields = namesOf(modelSchemas.Edge);

const limits = { ...noLimits, maxDepth: 32 };

function project<Element extends Node | Edge>(
  element: Element,
  kind: string,
  names: ReadonlySet<string>,
  projection: ((element: Element) => object) | undefined,
): ProjectedElement {
  if (!projection) {
    const isPublic = ([name]: [string, unknown]): boolean => names.has(name);
    const fields = Object.fromEntries(Object.entries(element).filter(isPublic));
    // What is not plain data is left out: `data` often holds a callback, and that is no reason to fail.
    return copyPlain(fields, limits, () => true) as ProjectedElement;
  }
  const refuse = (path: string, message: string): never => {
    throw new TypeError(`The projection of the ${kind} "${element.id}" is refused. At "${path}": ${message}.`);
  };
  const copy = copyPlain(projection(element), limits, (path, message) => refuse(toPointer(path), message));
  if (typeof copy !== 'object' || copy === null || Array.isArray(copy)) return refuse('', 'must be an object');
  return copy as ProjectedElement;
}

/**
 * A node as an agent sees it: a plain copy.
 *
 * **Without a projection everything is shown:** the public fields of a node, and `data` as it is, private
 * fields included. Only what is not plain data is left out: functions, signals, DOM elements, dates and
 * other instances of classes, `NaN` and infinite numbers, and fields the data model does not name.
 *
 * @param node - the node
 * @param projection - the projection of the application, if it has one
 * @returns the fields to show
 * @throws TypeError when the projection returns something that is not plain data. It is a mistake of the
 *   application, so the message is for its developer and not for the agent
 */
export function projectNode(node: Node, projection?: FlowProjection): ProjectedElement {
  return project(node, 'node', nodeFields, projection?.node);
}

/**
 * An edge as an agent sees it. See {@link projectNode}.
 *
 * @param edge - the edge
 * @param projection - the projection of the application, if it has one
 * @returns the fields to show
 * @throws TypeError when the projection returns something that is not plain data
 */
export function projectEdge(edge: Edge, projection?: FlowProjection): ProjectedElement {
  return project(edge, 'edge', edgeFields, projection?.edge);
}
