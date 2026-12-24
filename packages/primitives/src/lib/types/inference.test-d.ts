// What the compiler knows when an application names its node and edge types once. Checked by
// `pnpm typecheck`; nothing here runs.
import { signal, type InputSignal, type OutputEmitterRef, type Signal } from '@angular/core';
import type { Edge, InternalNode, Node, NodeChange, Viewport } from '@wireloom/kernel';
import { injectFlow } from '../api';
import { provideNodeBehavior, withCommands, withGuards, withKeymap } from '../config';
import { injectConnection } from '../connection';
import { injectEdgeContext } from '../edge';
import type { WlFlow } from '../flow';
import { injectNodeContext, type WlNode } from '../node';
import { injectOnSelectionChange } from '../selection';
import { injectFlowCommands } from '../state/commands';
import { injectEdges, injectEdgesData } from '../state/edges';
import { injectFlowEvent } from '../state/events';
import { injectInternalNode, injectNode, injectNodes, injectNodesData } from '../state/nodes';
import { injectChangeInterceptor } from '../state/transactions';
import type { NodeEvent, NodeTemplateContext, OfType } from './index';

type TaskNode = Node<{ title: string }, 'task'>;
type NoteNode = Node<{ text: string }, 'note'>;
type AppNode = TaskNode | NoteNode;
type AppEdge = Edge<{ weight: number }, 'weighted'>;

describe('inject functions', () => {
  it('return the types of the application', () => {
    expectTypeOf(injectNodes<AppNode>()).toEqualTypeOf<Signal<AppNode[]>>();
    expectTypeOf(injectNodes()).toEqualTypeOf<Signal<Node[]>>();
    expectTypeOf(injectNode<TaskNode>(signal('a'))).toEqualTypeOf<Signal<TaskNode | undefined>>();
    expectTypeOf(injectInternalNode<TaskNode>('a')).toEqualTypeOf<Signal<InternalNode<TaskNode> | undefined>>();
    expectTypeOf(injectEdges<AppEdge>()).toEqualTypeOf<Signal<AppEdge[]>>();
    expectTypeOf(injectNodeContext<TaskNode>().data()).toEqualTypeOf<{ title: string }>();
    expectTypeOf(injectEdgeContext<AppEdge>().data()).toEqualTypeOf<{ weight: number } | undefined>();
  });

  it('return one entry for an id and a list for a list', () => {
    const one = injectNodesData<AppNode>('a')();
    const many = injectNodesData<AppNode>(['a', 'b'])();
    expectTypeOf(many).toBeArray();
    if (one?.type === 'task') expectTypeOf(one.data).toEqualTypeOf<{ title: string }>();
    expectTypeOf(injectEdgesData<AppEdge>(signal(['e']))).returns.toBeArray();
  });

  it('narrow a selected part of the connection', () => {
    expectTypeOf(injectConnection((connection) => connection.inProgress)).toEqualTypeOf<Signal<boolean>>();
    injectConnection((connection) => {
      if (connection.inProgress) expectTypeOf(connection.fromNode).toEqualTypeOf<InternalNode>();
      else expectTypeOf(connection.fromNode).toBeNull();
    });
  });

  it('know the payload of an event by its name', () => {
    injectFlowEvent('nodeClick', (event) => expectTypeOf(event).toEqualTypeOf<NodeEvent>());
    injectFlowEvent<'nodeClick', TaskNode>('nodeClick', ({ node }) => expectTypeOf(node).toEqualTypeOf<TaskNode>());
    injectOnSelectionChange<AppNode, AppEdge>(({ nodes, edges }) => {
      expectTypeOf(nodes).toEqualTypeOf<AppNode[]>();
      expectTypeOf(edges).toEqualTypeOf<AppEdge[]>();
    });
    // @ts-expect-error -- there is no such event
    injectFlowEvent('nodeClicked', () => undefined);
  });

  it('know the instance and the changes', () => {
    const flow = injectFlow<AppNode, AppEdge>();
    expectTypeOf(flow.getNode('a')).toEqualTypeOf<AppNode | undefined>();
    expectTypeOf(flow.getEdges()).toEqualTypeOf<AppEdge[]>();
    flow.setNodes((nodes) => nodes.filter((node) => node.type === 'task'));
    // @ts-expect-error -- not a node of the application
    flow.addNodes({ id: 'a', position: { x: 0, y: 0 }, type: 'other', data: {} });
    injectChangeInterceptor<AppNode, AppEdge>((transaction, next) => {
      expectTypeOf(transaction.nodeChanges).toEqualTypeOf<readonly NodeChange<AppNode>[]>();
      next(transaction);
    });
  });
});

describe('commands', () => {
  it('check the input and know the result', () => {
    const commands = injectFlowCommands();
    void commands.execute('viewport.zoomIn');
    void commands.execute('viewport.zoomTo', { zoom: 2 });
    // @ts-expect-error -- the zoom is missing
    void commands.execute('viewport.zoomTo');
    // @ts-expect-error -- not an input of this command
    void commands.execute('selection.set', { node: 'a' });
    void commands.execute('tasks.complete', { ids: ['a'] });
    withKeymap({ 'Mod+a': 'selection.selectAll', 'Mod+z': 'history.undo', Backspace: null });
    withCommands({ id: 'tasks.complete', execute: ({ ids }: { ids: string[] }) => ids.length });
  });

  it('know the types in guards and behaviours', () => {
    withGuards<AppNode, AppEdge>({ canConnect: (connection) => 'source' in connection });
    provideNodeBehavior(() => {
      injectNodeContext();
    });
  });
});

describe('directives', () => {
  it('have typed inputs and outputs', () => {
    expectTypeOf<WlFlow<AppNode, AppEdge>['nodeClick']>().toEqualTypeOf<OutputEmitterRef<NodeEvent<AppNode>>>();
    expectTypeOf<WlFlow['viewport']>().toEqualTypeOf<InputSignal<Viewport | undefined>>();
    expectTypeOf<ReturnType<WlNode['selected']>>().toEqualTypeOf<boolean>();
  });

  it('narrow a template to its type', () => {
    expectTypeOf<OfType<AppNode, 'task'>>().toEqualTypeOf<TaskNode>();
    expectTypeOf<OfType<AppNode, string>>().toEqualTypeOf<AppNode>();
    expectTypeOf<NodeTemplateContext<TaskNode>['data']>().toEqualTypeOf<{ title: string }>();
  });
});
