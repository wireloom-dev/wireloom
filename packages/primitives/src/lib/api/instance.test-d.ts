// What the compiler knows of the instance when an application names its node and edge types. Checked by
// `pnpm typecheck`; nothing here runs.
import type { WritableSignal } from '@angular/core';
import type { Edge, EdgeChange, InternalNode, Node, NodeChange, NodeChangeset } from '@wireloom/kernel';
import type { DeletedElements, FlowDocument, WireloomInstance } from '../types';
import { edgesState, injectFlow, nodesState } from './index';

type TaskNode = Node<{ title: string; done: boolean }, 'task'>;
type NoteNode = Node<{ text: string }, 'note'>;
type AppNode = TaskNode | NoteNode;
type WeightedEdge = Edge<{ weight: number }, 'weighted'>;
type PlainEdge = Edge<{ note: string }, 'plain'>;
type AppEdge = WeightedEdge | PlainEdge;

const position = { x: 0, y: 0 };
const task: TaskNode = { id: 't', type: 'task', position, data: { title: 'a', done: false } };
const edge: WeightedEdge = { id: 'e', type: 'weighted', source: 'a', target: 'b', data: { weight: 1 } };

describe('injectFlow with the types of an application', () => {
  const flow = injectFlow<AppNode, AppEdge>();

  it('reads them', () => {
    expectTypeOf(flow.getNodes()).toEqualTypeOf<AppNode[]>();
    expectTypeOf(flow.getNode('a')).toEqualTypeOf<AppNode | undefined>();
    expectTypeOf(flow.getInternalNode('a')).toEqualTypeOf<InternalNode<AppNode> | undefined>();
    expectTypeOf(flow.getSelectedNodes()).toEqualTypeOf<AppNode[]>();
    expectTypeOf(flow.getIntersectingNodes({ id: 'a' })).toEqualTypeOf<AppNode[]>();
    expectTypeOf(flow.getEdges()).toEqualTypeOf<AppEdge[]>();
    expectTypeOf(flow.getEdge('a')).toEqualTypeOf<AppEdge | undefined>();
    expectTypeOf(flow.getSelectedEdges()).toEqualTypeOf<AppEdge[]>();
    expectTypeOf(flow.toObject()).toEqualTypeOf<FlowDocument<AppNode, AppEdge>>();
    expectTypeOf(flow.deleteElements({})).toEqualTypeOf<Promise<DeletedElements<AppNode, AppEdge>>>();
    const node = flow.getNode('a');
    if (node?.type === 'task') expectTypeOf(node.data).toEqualTypeOf<{ title: string; done: boolean }>();
    else if (node) expectTypeOf(node.data).toEqualTypeOf<{ text: string }>();
  });

  it('accepts nothing else for nodes', () => {
    flow.addNodes(task);
    flow.addNodes([task, { id: 'n', type: 'note', position, data: { text: '' } }]);
    flow.setNodes((nodes) => nodes.filter(({ type }) => type === 'task'));
    flow.updateNode('t', { hidden: true });
    flow.updateNode('t', (node) => (node.type === 'task' ? { selected: node.data.done } : {}));
    flow.updateNodeData('t', { done: true });
    flow.updateNodeData('t', (node) => (node.type === 'note' ? { text: node.data.text } : { title: '' }));
    flow.getNodesBounds([task, 'n']);
    void flow.fitView({ nodes: [task, { id: 'n' }] });
    // @ts-expect-error -- not a type of the application
    flow.addNodes({ id: 'x', type: 'other', position, data: {} });
    // @ts-expect-error -- the data of a note on a task
    flow.addNodes([{ id: 'x', type: 'task', position, data: { text: '' } }]);
    // @ts-expect-error -- not a type of the application
    flow.setNodes([{ id: 'x', type: 'other', position, data: {} }]);
    // @ts-expect-error -- not a type of the application
    flow.updateNode('t', { type: 'other' });
    // @ts-expect-error -- no node has this field in its data
    flow.updateNodeData('t', { colour: 'red' });
    // @ts-expect-error -- the wrong type of a field
    flow.updateNodeData('t', { done: 'yes' });
  });

  it('accepts nothing else for edges', () => {
    flow.addEdges(edge);
    flow.setEdges((edges) => [...edges, edge]);
    flow.updateEdge('e', { animated: true });
    flow.updateEdgeData('e', { weight: 2 });
    flow.updateEdgeData('e', (current) => (current.type === 'weighted' ? { weight: 3 } : { note: '' }));
    // @ts-expect-error -- not a type of the application
    flow.addEdges({ id: 'x', source: 'a', target: 'b', type: 'other' });
    // @ts-expect-error -- the wrong data
    flow.setEdges([{ ...edge, data: { weight: 'heavy' } }]);
    // @ts-expect-error -- not a type of the application
    flow.updateEdge('e', { type: 'other' });
    // @ts-expect-error -- no edge has this field in its data
    flow.updateEdgeData('e', { colour: 'red' });
  });

  it('has the types of upstream without arguments', () => {
    const plain = injectFlow();
    expectTypeOf(plain).toEqualTypeOf<WireloomInstance>();
    expectTypeOf(plain.getNodes()).toEqualTypeOf<Node[]>();
    expectTypeOf(plain.getEdge('a')).toEqualTypeOf<Edge | undefined>();
    plain.updateNodeData('a', { anything: 1 });
    expectTypeOf(injectFlow<TaskNode>().getEdges()).toEqualTypeOf<Edge[]>();
  });

  it('knows the result of a transaction and of a command', () => {
    expectTypeOf(flow.transact(() => 1)).toEqualTypeOf<number>();
    // @ts-expect-error -- the zoom is missing
    void flow.commands.execute('viewport.zoomTo');
  });
});

describe('nodesState and edgesState', () => {
  it('keep the union', () => {
    const nodes = nodesState<AppNode>([task]);
    expectTypeOf(nodes()).toEqualTypeOf<AppNode[]>();
    expectTypeOf(nodes).toExtend<WritableSignal<AppNode[]>>();
    expectTypeOf<Parameters<typeof nodes.apply>[0]>().toEqualTypeOf<Iterable<NodeChange<AppNode>>>();
    expectTypeOf<NodeChangeset<AppNode>>().toExtend<Parameters<typeof nodes.apply>[0]>();
    const edges = edgesState<AppEdge>();
    expectTypeOf(edges()).toEqualTypeOf<AppEdge[]>();
    expectTypeOf<Parameters<typeof edges.apply>[0]>().toEqualTypeOf<Iterable<EdgeChange<AppEdge>>>();
    expectTypeOf(nodesState()()).toEqualTypeOf<Node[]>();
    // @ts-expect-error -- not a type of the application
    nodes.set([{ id: 'x', type: 'other', position, data: {} }]);
    // @ts-expect-error -- not a type of the application
    edges.set([{ id: 'x', source: 'a', target: 'b', type: 'other' }]);
  });
});
