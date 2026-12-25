import {
  validateInput,
  type FlowToolIssue,
  type InputLimits,
  type JsonSchema,
  type XYPosition,
} from '@wireloom/kernel';
import { compact, isSame } from './plain';

/*
 * What an agent says about a diagram, checked. The agent is not trusted: what does not fit is left out and said, and
 * nothing that comes out of here is anything but plain data.
 */

/** How much of a diagram an agent may send. */
export interface AgentGraphLimits {
  /**
   * The most nodes of one flow.
   *
   * @default 500
   */
  readonly nodes?: number;
  /**
   * The most edges of one flow.
   *
   * @default 1000
   */
  readonly edges?: number;
}

/** A node as an agent sends it. */
export interface AgentNode {
  readonly id: string;
  readonly label?: string;
  /** One of the types the application allows. Left out for any other, so that the default node is drawn. */
  readonly type?: string;
  /** Where it is. Left out when the agent leaves it to the layout. */
  readonly position?: XYPosition;
  readonly width?: number;
  readonly height?: number;
  /** The component of the surface that is its content. */
  readonly slot?: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

/** An edge as an agent sends it. */
export interface AgentEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly sourceHandle?: string;
  readonly targetHandle?: string;
  readonly label?: string;
  /** A built-in type or one the application allows. */
  readonly type?: string;
  readonly animated?: boolean;
}

/** The diagram of an agent, as far as it can be drawn. */
export interface AgentGraph {
  readonly nodes: ReadonlyMap<string, AgentNode>;
  readonly edges: ReadonlyMap<string, AgentEdge>;
  /** What was left out and why, in one text for the agent. */
  readonly dropped?: string;
  /** Why nothing is drawn. */
  readonly refused?: string;
}

/** What {@link readGraph} reads: the properties of the component as they arrive. */
export interface AgentGraphInput {
  readonly nodes: unknown;
  readonly edges: unknown;
  /** Places by node id, stronger than the ones of the nodes. */
  readonly positions?: unknown;
}

/** What the application allows. */
export interface AgentGraphRules {
  readonly nodeTypes: readonly string[];
  readonly edgeTypes: readonly string[];
  readonly limits: Required<AgentGraphLimits>;
}

export const defaultLimits: Required<AgentGraphLimits> = { nodes: 500, edges: 1000 };

/** The types of the kit. An edge of one of them needs nothing from the application. */
const builtInEdges = ['default', 'straight', 'step', 'smoothstep', 'simplebezier'];
/** How many letters of a label are shown. */
const maxLabel = 500;
/** How many problems one report names. */
const maxNamed = 5;
/** What one node or edge may bring. */
const limits: InputLimits = { maxDepth: 16, maxItems: 1_000, maxStringLength: 20_000, maxIssues: 1 };

const id: JsonSchema = { type: 'string', minLength: 1, maxLength: 200 };
const name: JsonSchema = { type: 'string', maxLength: 200 };
const label: JsonSchema = { type: ['string', 'number'] };
const coordinate: JsonSchema = { type: 'number', minimum: -1_000_000, maximum: 1_000_000 };
const size: JsonSchema = { type: 'number', minimum: 1, maximum: 10_000 };

const nodeSchema: JsonSchema = {
  type: 'object',
  properties: {
    id,
    label,
    type: name,
    x: coordinate,
    y: coordinate,
    width: size,
    height: size,
    slot: name,
    data: { type: 'object', additionalProperties: true },
  },
  required: ['id'],
  // A model likes to add a word of its own. It does nothing.
  additionalProperties: true,
};
const edgeSchema: JsonSchema = {
  type: 'object',
  properties: {
    id,
    source: id,
    target: id,
    sourceHandle: name,
    targetHandle: name,
    label,
    type: name,
    animated: { type: 'boolean' },
  },
  required: ['source', 'target'],
  additionalProperties: true,
};
const placeSchema: JsonSchema = {
  type: 'object',
  properties: { x: coordinate, y: coordinate },
  required: ['x', 'y'],
  additionalProperties: true,
};

type Fields = Readonly<Record<string, unknown>>;
interface Entry {
  /** The index or the name it was found under. */
  readonly key: string;
  readonly value: unknown;
}

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;

/** The first letters of a label, without half of a character at the end. */
function shorten(value: string | undefined): string | undefined {
  if (value === undefined || value.length <= maxLabel) return value;
  return `${value.slice(0, maxLabel).replace(/[\uD800-\uDBFF]$/, '')}…`;
}

/**
 * The entries of a list, or of an object by id. `undefined` when there are more than allowed, so that a huge one is
 * not looked through. What an agent has removed from a list leaves a hole, which is no entry.
 */
function entriesOf(value: unknown, most: number): readonly Entry[] | undefined {
  if (!isObject(value)) return [];
  const names = Object.keys(value);
  if (names.length > most) return undefined;
  return names.flatMap((key) => {
    const each: unknown = Reflect.get(value, key);
    if (each === undefined || each === null) return [];
    return [{ key, value: Array.isArray(value) || !isObject(each) ? each : { ...each, id: key } }];
  });
}

class Problems {
  private readonly named: string[] = [];
  private count = 0;

  add(kind: string, key: string, message: string): void {
    this.count += 1;
    if (this.named.length < maxNamed) this.named.push(`/${kind}/${key.slice(0, 80)}: ${message}`);
  }

  /** One text for all of them. */
  toString(): string | undefined {
    const more = this.count - this.named.length;
    if (this.count === 0) return undefined;
    return `Left out of the diagram: ${this.named.join('; ')}${more > 0 ? `; and ${String(more)} more` : ''}.`;
  }
}

const describe = ({ path, message }: FlowToolIssue): string => (path ? `${path.slice(1, 80)} ${message}` : message);

/** The same element as before when it says the same, so that what has not changed can be told by its identity. */
function keep<Value>(before: ReadonlyMap<string, Value> | undefined, key: string, next: Value): Value {
  const known = before?.get(key);
  return known !== undefined && isSame(known, next) ? known : next;
}

const refuse = (what: string, most: number): AgentGraph => ({
  nodes: new Map(),
  edges: new Map(),
  refused: `The diagram has more than ${String(most)} ${what} and is not shown. Send fewer.`,
});

/** Reads the places a user has given the nodes. */
function readPlaces(value: unknown, most: number): ReadonlyMap<string, XYPosition> {
  const places = new Map<string, XYPosition>();
  for (const { key, value: place } of entriesOf(value, most) ?? []) {
    const checked = validateInput(placeSchema, place, limits);
    if (!checked.ok) continue;
    const { x, y } = checked.value as XYPosition;
    places.set(key, { x, y });
  }
  return places;
}

/**
 * Reads what an agent sent. It never throws, and it keeps nothing of the input: the answer is a copy.
 *
 * A node or an edge that is wrong is left out, and so is an edge to a node that is not there. A diagram with too many
 * of them is refused as a whole.
 *
 * @param input - the properties of the component
 * @param rules - what the application allows
 * @param before - what was read the last time. An element that says the same is the same object again
 */
export function readGraph(input: AgentGraphInput, rules: AgentGraphRules, before?: AgentGraph): AgentGraph {
  const { limits: most, nodeTypes, edgeTypes } = rules;
  const nodeEntries = entriesOf(input.nodes, most.nodes);
  if (!nodeEntries) return refuse('nodes', most.nodes);
  const edgeEntries = entriesOf(input.edges, most.edges);
  if (!edgeEntries) return refuse('edges', most.edges);

  const problems = new Problems();
  // Twice the nodes: places of nodes that have gone may still be there.
  const places = readPlaces(input.positions, 2 * most.nodes);
  const nodes = new Map<string, AgentNode>();
  for (const { key, value } of nodeEntries) {
    const checked = validateInput(nodeSchema, value, limits);
    if (!checked.ok) {
      problems.add('nodes', key, checked.issues.map(describe).join(', '));
      continue;
    }
    const node = checked.value as Fields;
    const nodeId = node['id'] as string;
    if (nodes.has(nodeId)) {
      problems.add('nodes', key, 'there is another node with this id');
      continue;
    }
    const { x, y, type } = node;
    const own = typeof x === 'number' && typeof y === 'number' ? { x, y } : undefined;
    const next = compact<AgentNode>({
      id: nodeId,
      label: shorten(text(node['label'])),
      type: nodeTypes.includes(type as string) ? (type as string) : undefined,
      position: places.get(nodeId) ?? own,
      width: node['width'] as number | undefined,
      height: node['height'] as number | undefined,
      slot: node['slot'] ? (node['slot'] as string) : undefined,
      data: node['data'] as AgentNode['data'],
    });
    nodes.set(nodeId, keep(before?.nodes, nodeId, next));
  }

  const edges = new Map<string, AgentEdge>();
  for (const { key, value } of edgeEntries) {
    const checked = validateInput(edgeSchema, value, limits);
    if (!checked.ok) {
      problems.add('edges', key, checked.issues.map(describe).join(', '));
      continue;
    }
    const edge = checked.value as Fields;
    const [source, target] = [edge['source'] as string, edge['target'] as string];
    const missing = [source, target].filter((end) => !nodes.has(end));
    if (missing.length > 0) {
      problems.add('edges', key, `there is no node ${missing.map((end) => JSON.stringify(end)).join(' and ')}`);
      continue;
    }
    // Only a node type of the application can have more than one handle.
    const handle = (end: string, given: unknown): string | undefined =>
      nodes.get(end)?.type && !nodes.get(end)?.slot && given ? (given as string) : undefined;
    const sourceHandle = handle(source, edge['sourceHandle']);
    const targetHandle = handle(target, edge['targetHandle']);
    const edgeId = (edge['id'] as string | undefined) ?? nameOf([source, sourceHandle, target, targetHandle], edges);
    if (edges.has(edgeId)) {
      problems.add('edges', key, 'there is another edge with this id');
      continue;
    }
    const { type } = edge;
    const isKnown = builtInEdges.includes(type as string) || edgeTypes.includes(type as string);
    const next = compact<AgentEdge>({
      id: edgeId,
      source,
      target,
      sourceHandle,
      targetHandle,
      label: shorten(text(edge['label'])),
      type: isKnown ? (type as string) : undefined,
      animated: edge['animated'] as boolean | undefined,
    });
    edges.set(edgeId, keep(before?.edges, edgeId, next));
  }

  const dropped = problems.toString();
  return { nodes, edges, ...(dropped !== undefined && { dropped }) };
}

/** An id for an edge that has none. It stays the same as long as the edge joins the same. */
function nameOf(ends: readonly (string | undefined)[], edges: ReadonlyMap<string, unknown>): string {
  const base = JSON.stringify(ends);
  let edgeId = base;
  for (let count = 2; edges.has(edgeId); count += 1) edgeId = `${base} ${String(count)}`;
  return edgeId;
}

/**
 * Reads the ids of the selected nodes.
 *
 * @returns `undefined` when the agent says nothing about the selection
 */
export function readSelection(value: unknown): ReadonlySet<string> | undefined {
  if (value === undefined || value === null) return undefined;
  // A single id is what a model writes first.
  const list: readonly unknown[] = Array.isArray(value) ? value : [value];
  return new Set(list.slice(0, 10_000).filter((each) => typeof each === 'string'));
}
