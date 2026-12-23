import { DEFAULT_MAX_CHARS, describeFlow, type DescribeOptions } from '../tools/describe';
import type { AnyCommand } from '../tools/flow-tools';
import { Refusal } from '../tools/contract';
import type { JsonSchema, Issue } from '../tools/json-schema';
import type { FlowEdge, FlowNode, FlowTx } from './store';

const id: JsonSchema = { type: 'string', minLength: 1, maxLength: 128 };
const ids: JsonSchema = { type: 'array', items: id, maxItems: 500, default: [] };
const position: JsonSchema = {
  type: 'object',
  properties: { x: { type: 'number' }, y: { type: 'number' } },
  required: ['x', 'y'],
};
const data: JsonSchema = { type: 'object', additionalProperties: true };
const node: JsonSchema = {
  type: 'object',
  properties: { id, type: id, position, data },
  required: ['position'],
};
const edge: JsonSchema = {
  type: 'object',
  properties: { id, source: id, target: id, label: { type: 'string', maxLength: 500 } },
  required: ['source', 'target'],
};
const nodes: JsonSchema = { type: 'array', items: node, maxItems: 200, default: [] };
const edges: JsonSchema = { type: 'array', items: edge, maxItems: 400, default: [] };

type NodeInput = Partial<Pick<FlowNode, 'id' | 'type' | 'data'>> & Pick<FlowNode, 'position'>;
type EdgeInput = Omit<FlowEdge, 'id'> & { id?: string };
type NodeUpdate = Partial<Omit<FlowNode, 'id'>> & { id: string };
type EdgeUpdate = Partial<Omit<FlowEdge, 'id'>> & { id: string };
export interface PatchInput {
  add: { nodes: NodeInput[]; edges: EdgeInput[] };
  update: { nodes: NodeUpdate[]; edges: EdgeUpdate[] };
  remove: { nodes: string[]; edges: string[] };
}

function refuseIf(issues: Issue[], message: string): void {
  if (issues.length) throw new Refusal(message, issues);
}

function addNodes(tx: FlowTx, input: readonly NodeInput[], newId: () => string, at: string): string[] {
  const issues: Issue[] = [];
  const added = input.map((item, i) => {
    const next: FlowNode = { ...item, id: item.id ?? newId(), data: item.data ?? {} };
    if (tx.nodes.has(next.id)) issues.push({ path: `${at}/${i}/id`, message: 'a node with this id exists' });
    tx.nodes.set(next.id, next);
    return next.id;
  });
  refuseIf(issues, 'Some nodes cannot be added.');
  return added;
}

function addEdges(tx: FlowTx, input: readonly EdgeInput[], newId: () => string, at: string): string[] {
  const issues: Issue[] = [];
  const added = input.map((item, i) => {
    const next: FlowEdge = { ...item, id: item.id ?? newId() };
    if (tx.edges.has(next.id)) issues.push({ path: `${at}/${i}/id`, message: 'an edge with this id exists' });
    for (const end of ['source', 'target'] as const) {
      const target = tx.nodes.get(next[end]);
      if (!target) issues.push({ path: `${at}/${i}/${end}`, message: 'no such node' });
      else if (target.connectable === false)
        issues.push({ path: `${at}/${i}/${end}`, message: 'this node is not connectable' });
    }
    tx.edges.set(next.id, next);
    return next.id;
  });
  refuseIf(issues, 'Some edges cannot be added.');
  return added;
}

function remove(tx: FlowTx, nodeIds: readonly string[], edgeIds: readonly string[], at: string) {
  const issues: Issue[] = [];
  const check = (kind: 'nodes' | 'edges', list: readonly string[]) =>
    list.forEach((key, i) => {
      const found = tx[kind].get(key);
      if (!found) issues.push({ path: `${at}/${kind}/${i}`, message: 'does not exist' });
      else if (found.deletable === false) issues.push({ path: `${at}/${kind}/${i}`, message: 'is not deletable' });
    });
  check('nodes', nodeIds);
  check('edges', edgeIds);
  refuseIf(issues, 'Nothing was removed.');
  const gone = new Set(nodeIds);
  const removedEdges = [...tx.edges.values()]
    .filter((e) => edgeIds.includes(e.id) || gone.has(e.source) || gone.has(e.target))
    .map((e) => e.id);
  nodeIds.forEach((key) => tx.nodes.delete(key));
  removedEdges.forEach((key) => tx.edges.delete(key));
  return { nodes: [...nodeIds], edges: removedEdges };
}

/** `newId` comes from the runtime, so two flows never share a counter. */
export function graphCommands(newId: (prefix: string) => string): AnyCommand[] {
  return [
    {
      id: 'graph.describe',
      tool: {
        description:
          'Describes the diagram as compact text: one line per node (id, type, position, label) and per edge, in pages. Use it first to learn the ids.',
        inputSchema: {
          type: 'object',
          properties: {
            cursor: { type: 'integer', minimum: 0, default: 0, description: 'Node offset from nextCursor.' },
            limit: { type: 'integer', minimum: 1, maximum: 200, default: 20, description: 'Nodes per page.' },
            type: { type: 'string', maxLength: 128, description: 'Only nodes of this type.' },
            search: { type: 'string', maxLength: 100, description: 'Only nodes whose id or label contains this.' },
            around: { type: 'string', maxLength: 128, description: 'Only this node and its neighbours.' },
          },
        },
        readOnly: true,
        untrustedContent: true,
      },
      execute: (tx: FlowTx, input: DescribeOptions) =>
        describeFlow({ nodes: [...tx.nodes.values()], edges: [...tx.edges.values()], viewport: tx.viewport }, input),
    },
    {
      id: 'graph.getNodes',
      tool: {
        description: 'Returns whole nodes, including their data, by id.',
        inputSchema: {
          type: 'object',
          properties: { ids: { type: 'array', items: id, minItems: 1, maxItems: 50 } },
          required: ['ids'],
        },
        readOnly: true,
        untrustedContent: true,
      },
      execute: (tx: FlowTx, input: { ids: string[] }) => {
        const result = {
          nodes: input.ids.flatMap((key) => {
            const found = tx.nodes.get(key);
            return found ? [found] : [];
          }),
          missing: input.ids.filter((key) => !tx.nodes.has(key)),
        };
        // `data` is the application's and can be any size.
        if (JSON.stringify(result).length > DEFAULT_MAX_CHARS) throw new Refusal('Too large: ask for fewer ids.');
        return result;
      },
    },
    {
      id: 'graph.addNodes',
      tool: {
        description: 'Adds nodes to the diagram. Ids must be new; leave id out to have one assigned.',
        inputSchema: { type: 'object', properties: { nodes: { ...nodes, minItems: 1 } }, required: ['nodes'] },
      },
      execute: (tx: FlowTx, input: { nodes: NodeInput[] }) => ({
        added: { nodes: addNodes(tx, input.nodes, () => newId('node-'), '/nodes') },
      }),
    },
    {
      id: 'graph.addEdges',
      tool: {
        description: 'Connects nodes. source and target are ids of existing nodes.',
        inputSchema: { type: 'object', properties: { edges: { ...edges, minItems: 1 } }, required: ['edges'] },
      },
      execute: (tx: FlowTx, input: { edges: EdgeInput[] }) => ({
        added: { edges: addEdges(tx, input.edges, () => newId('edge-'), '/edges') },
      }),
    },
    {
      id: 'graph.remove',
      tool: {
        description:
          'Deletes nodes and edges by id. Edges of a deleted node are deleted too. The user may be asked to confirm.',
        inputSchema: { type: 'object', properties: { nodes: ids, edges: ids } },
        consequential: true,
      },
      execute: (tx: FlowTx, input: { nodes: string[]; edges: string[] }) => ({
        removed: remove(tx, input.nodes, input.edges, ''),
      }),
    },
  ];
}

/** One call for a mixed change, so a shared-state delta is one transaction and one confirmation. */
export function patchCommand(newId: (prefix: string) => string): AnyCommand {
  const update = (entity: JsonSchema): JsonSchema => ({
    type: 'array',
    maxItems: 400,
    default: [],
    items: { type: 'object', properties: { ...entity.properties, id }, required: ['id'] },
  });
  return {
    id: 'graph.patch',
    tool: {
      description: 'Adds, changes and removes nodes and edges in one step.',
      inputSchema: {
        type: 'object',
        properties: {
          add: { type: 'object', properties: { nodes, edges }, default: { nodes: [], edges: [] } },
          update: {
            type: 'object',
            properties: { nodes: update(node), edges: update(edge) },
            default: { nodes: [], edges: [] },
          },
          remove: { type: 'object', properties: { nodes: ids, edges: ids }, default: { nodes: [], edges: [] } },
        },
      },
      consequential: (input: PatchInput) => input.remove.nodes.length + input.remove.edges.length > 0,
    },
    execute: (tx: FlowTx, input: PatchInput) => {
      const removed = remove(tx, input.remove.nodes, input.remove.edges, '/remove');
      const issues: Issue[] = [];
      input.update.nodes.forEach((change, i) => {
        const current = tx.nodes.get(change.id);
        if (!current) return issues.push({ path: `/update/nodes/${i}/id`, message: 'does not exist' });
        if (change.position && current.draggable === false) {
          return issues.push({ path: `/update/nodes/${i}/position`, message: 'is not draggable' });
        }
        return tx.nodes.set(change.id, { ...current, ...change });
      });
      input.update.edges.forEach((change, i) => {
        const current = tx.edges.get(change.id);
        if (!current) issues.push({ path: `/update/edges/${i}/id`, message: 'does not exist' });
        else tx.edges.set(change.id, { ...current, ...change });
      });
      refuseIf(issues, 'The change no longer applies.');
      const added = {
        nodes: addNodes(tx, input.add.nodes ?? [], () => newId('node-'), '/add/nodes'),
        edges: addEdges(tx, input.add.edges ?? [], () => newId('edge-'), '/add/edges'),
      };
      return {
        added,
        updated: { nodes: input.update.nodes.map((n) => n.id), edges: input.update.edges.map((e) => e.id) },
        removed,
      };
    },
  };
}
