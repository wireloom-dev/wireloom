import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { CommittedTransaction, Edge, Node } from '@wireloom/kernel';
import { provideWireloom, withChangeInterceptors, withGuards } from '../config';
import { EdgesState, FlowCommands, FlowDeletion, FlowTransactions, Keymap, SelectionState } from '../contracts';
import { createDragFlow, type Setup } from '../drag/drag-harness.test-d';
import { DefaultKeymap } from '../keyboard/default-keymap';
import { nestedNodes, renderOnServer, testNode } from '../testing-internal';
import type { DeleteElementsOptions, DeletedElements, FlowElements, OnBeforeDelete } from '../types';
import { WlFlow } from '../flow';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { FLOW_OVERRIDES } from '../tokens';
import { DefaultFlowDeletion } from './default-flow-deletion';

const toIds = ({ nodes, edges }: FlowElements) => [nodes.map(({ id }) => id), edges.map(({ id }) => id)];
const row = (): Pick<Setup, 'nodes' | 'edges'> => ({
  nodes: [testNode('a', 0, 0), testNode('b', 200, 0), testNode('c', 400, 0)],
  edges: [
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'bc', source: 'b', target: 'c' },
  ],
});

/** A flow with everything real but the browser and the time, and what the outputs told. */
function setup(given: Partial<Setup> = {}) {
  const flow = createDragFlow({
    ...row(),
    ...given,
    providers: [{ provide: Keymap, useClass: DefaultKeymap }, ...(given.providers ?? [])],
  });
  const { injector, events, state, edges } = flow;
  const told: unknown[] = [];
  events.on('transaction', () => told.push('transaction'));
  events.on('edgesDelete', (deleted) => told.push(['edges', ...deleted.map(({ id }) => id)]));
  events.on('nodesDelete', (deleted) => told.push(['nodes', ...deleted.map(({ id }) => id)]));
  events.on('delete', (deleted) => told.push(['delete', ...toIds(deleted)]));
  injector.get(Keymap);
  return {
    ...flow,
    told,
    deletion: injector.get(FlowDeletion),
    commands: injector.get(FlowCommands),
    selection: injector.get(SelectionState),
    transactions: injector.get(FlowTransactions),
    left: () => [[...state.ids()], [...edges.ids()]],
  };
}

const settled = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('deleteElements', () => {
  it('deletes by id or by object, with the edges, and tells in the order of React Flow', async () => {
    const { deletion, told, left, array } = setup();
    const node = array()[0];
    const done = deletion.deleteElements({ nodes: [node ?? { id: '' }], edges: [{ id: 'bc' }] });
    // Without an asynchronous guard it has happened already.
    expect(left()).toEqual([['b', 'c'], []]);
    expect(told).toEqual(['transaction', ['edges', 'ab', 'bc'], ['nodes', 'a'], ['delete', ['a'], ['ab', 'bc']]]);
    const { deletedNodes, deletedEdges } = await done;
    expect(deletedNodes).toEqual([node]);
    expect(deletedEdges.map(({ id }) => id)).toEqual(['ab', 'bc']);
  });

  it('tells only what there is to tell', async () => {
    const { deletion, told } = setup();
    await deletion.deleteElements({ edges: [{ id: 'ab' }] });
    expect(told).toEqual(['transaction', ['edges', 'ab'], ['delete', [], ['ab']]]);
    told.length = 0;
    await deletion.deleteElements({ nodes: [{ id: 'nobody' }] });
    expect(told).toEqual([]);
  });

  it('leaves what is not deletable, also by the default options of the edges', async () => {
    const { deletion, left } = setup({
      nodes: [testNode('a', 0, 0, { deletable: false }), testNode('b', 200, 0)],
      edges: [
        { id: 'fixed', source: 'a', target: 'b' },
        { id: 'free', source: 'a', target: 'b', deletable: true },
      ],
      options: { defaultEdgeOptions: { deletable: false } },
    });
    const all = { nodes: [{ id: 'a' }, { id: 'b' }], edges: [{ id: 'fixed' }] };
    const { deletedNodes, deletedEdges } = await deletion.deleteElements(all);
    expect([deletedNodes.map(({ id }) => id), deletedEdges.map(({ id }) => id)]).toEqual([['b'], ['free']]);
    expect(left()).toEqual([['a'], ['fixed']]);
  });

  it('is one transaction with the descendants and their edges, and its inverse brings all of it back', async () => {
    const edges: Edge[] = [
      { id: 'inside', source: 'a1', target: 'b', data: { weight: 1 } },
      { id: 'out', source: 'a', target: 'free' },
    ];
    const seen: string[] = [];
    const { deletion, committed, left, state, events, injector, transactions } = setup({
      nodes: nestedNodes(),
      edges,
      providers: provideWireloom(
        withChangeInterceptors(({ nodeChanges, edgeChanges }, next, meta) => {
          seen.push(`interceptor ${String(nodeChanges.length)} ${String(edgeChanges.length)} ${meta.origin}`);
          next({ nodeChanges, edgeChanges });
        }),
      ),
    });
    events.on('nodeChanges', () => seen.push('nodeChanges'));
    events.on('edgeChanges', () => seen.push('edgeChanges'));
    const before = { nodes: state.list(), edges: injector.get(EdgesState).list(), ids: left() };
    await deletion.deleteElements({ nodes: [{ id: 'group' }] });
    expect(left()).toEqual([['free'], []]);
    expect(seen).toEqual(['interceptor 4 2 api', 'nodeChanges', 'edgeChanges']);
    expect(committed).toHaveLength(1);

    const [{ inverse }] = committed as [CommittedTransaction];
    transactions.commit(inverse);
    expect(left()).toEqual(before.ids);
    expect(state.list()).toEqual(before.nodes);
    expect(injector.get(EdgesState).list()).toEqual(before.edges);
  });

  it('tells what an interceptor let go, and nothing else', async () => {
    const { deletion, told, left } = setup({
      providers: provideWireloom(
        withChangeInterceptors((changes, next) => {
          next({ ...changes, nodeChanges: [] });
        }),
      ),
    });
    const { deletedNodes } = await deletion.deleteElements({ nodes: [{ id: 'a' }] });
    expect(deletedNodes).toEqual([]);
    expect(left()).toEqual([['a', 'b', 'c'], ['bc']]);
    expect(told).toEqual(['transaction', ['edges', 'ab'], ['delete', [], ['ab']]]);
  });

  it('is only proposed in a controlled flow, and told', async () => {
    const { deletion, told, left, events } = setup({ options: { controlled: true } });
    const proposed: string[] = [];
    events.on('nodeChanges', (changes) => proposed.push(...changes.toArray().map(({ id, type }) => `${type} ${id}`)));
    await deletion.deleteElements({ nodes: [{ id: 'a' }] });
    expect(proposed).toEqual(['remove a']);
    expect(told).toEqual([
      ['edges', 'ab'],
      ['nodes', 'a'],
      ['delete', ['a'], ['ab']],
    ]);
    expect(left()).toEqual([
      ['a', 'b', 'c'],
      ['ab', 'bc'],
    ]);
  });

  it('inside transact belongs to that transaction, and is told after it', async () => {
    const { deletion, transactions, committed, told } = setup();
    const done = transactions.transact(() => deletion.deleteElements({ nodes: [{ id: 'a' }] }), {
      origin: 'agent',
      label: 'tidy',
    });
    expect(told).toEqual(['transaction']);
    expect((await done).deletedNodes.map(({ id }) => id)).toEqual(['a']);
    expect(told).toEqual(['transaction', ['edges', 'ab'], ['nodes', 'a'], ['delete', ['a'], ['ab']]]);
    expect(committed.map(({ meta }) => [meta.origin, meta.label])).toEqual([['agent', 'tidy']]);
  });

  it('inside a transact that fails has not happened and is not told', async () => {
    const { deletion, transactions, told, left } = setup();
    let done: Promise<unknown> = Promise.resolve();
    expect(() => {
      transactions.transact(() => {
        done = deletion.deleteElements({ nodes: [{ id: 'a' }] });
        throw new Error('no');
      });
    }).toThrow('no');
    expect(await done).toEqual({ deletedNodes: [], deletedEdges: [] });
    expect(told).toEqual([]);
    expect(left()[0]).toEqual(['a', 'b', 'c']);
  });
});

describe('the guard beforeDelete', () => {
  it('gets the candidates in the injection context of the flow; a refusal changes and tells nothing', async () => {
    const asked: unknown[] = [];
    const guard: OnBeforeDelete = (elements) => {
      asked.push([toIds(elements), inject(SelectionState).nodeIds()]);
      return false;
    };
    const { deletion, told, left } = setup({ providers: provideWireloom(withGuards({ beforeDelete: guard })) });
    const result = await deletion.deleteElements({ nodes: [{ id: 'b' }] });
    expect(result).toEqual({ deletedNodes: [], deletedEdges: [] });
    expect(asked).toEqual([[[['b'], ['ab', 'bc']], []]]);
    expect(told).toEqual([]);
    expect(left()).toEqual([
      ['a', 'b', 'c'],
      ['ab', 'bc'],
    ]);
  });

  it('has the last word: the set it returns is deleted as it is, without the edges it left out', async () => {
    const { deletion, told, left } = setup({
      options: { beforeDelete: ({ nodes }) => ({ nodes, edges: [{ id: 'bc', source: 'b', target: 'c' }] }) },
    });
    await deletion.deleteElements({ nodes: [{ id: 'a' }, { id: 'b' }] });
    expect(left()).toEqual([['c'], ['ab']]);
    expect(told.at(-1)).toEqual(['delete', ['a', 'b'], ['bc']]);
  });

  it('may take its time: nothing changes until it answers, and the transaction keeps its origin', async () => {
    let answer: (value: boolean) => void = () => undefined;
    const { commands, committed, selection, told, left } = setup({
      options: { beforeDelete: () => new Promise<boolean>((resolve) => (answer = resolve)) },
    });
    selection.replace({ nodes: ['a'] });
    committed.length = told.length = 0;
    const done = commands.execute('selection.delete');
    await settled();
    expect(left()[0]).toEqual(['a', 'b', 'c']);
    expect(committed).toEqual([]);
    answer(true);
    expect(await done).toEqual({ nodes: ['a'], edges: ['ab'] });
    expect(left()).toEqual([['b', 'c'], ['bc']]);
    expect(committed.map(({ meta }) => [meta.origin, meta.label])).toEqual([['user', 'delete']]);
  });

  it('deletes what is still there when it answers', async () => {
    let answer: (value: boolean) => void = () => undefined;
    const { deletion, state, edges, told } = setup({
      options: { beforeDelete: () => new Promise<boolean>((resolve) => (answer = resolve)) },
    });
    const done = deletion.deleteElements({ nodes: [{ id: 'a' }, { id: 'b' }] });
    state.setNodes((nodes: readonly Node[]) => nodes.filter(({ id }) => id !== 'a'));
    edges.setEdges((all: readonly Edge[]) => all.filter(({ id }) => id !== 'ab'));
    answer(true);
    expect((await done).deletedNodes.map(({ id }) => id)).toEqual(['b']);
    expect(told.at(-1)).toEqual(['delete', ['b'], ['bc']]);
  });

  it('answers too late when the flow has ended', async () => {
    let answer: (value: boolean) => void = () => undefined;
    const { deletion, left, told } = setup({
      options: { beforeDelete: () => new Promise<boolean>((resolve) => (answer = resolve)) },
    });
    const done = deletion.deleteElements({ nodes: [{ id: 'a' }] });
    if (deletion instanceof DefaultFlowDeletion) deletion.reset();
    answer(true);
    expect(await done).toEqual({ deletedNodes: [], deletedEdges: [] });
    expect(left()[0]).toEqual(['a', 'b', 'c']);
    expect(told).toEqual([]);
  });

  it('is not needed by a deletion of the application, which the key and the end of the flow go to', async () => {
    const asked: unknown[] = [];
    class OwnDeletion extends FlowDeletion {
      override deleteElements(elements: DeleteElementsOptions): Promise<DeletedElements> {
        asked.push(elements);
        return Promise.resolve({ deletedNodes: [], deletedEdges: [] });
      }
    }
    TestBed.configureTestingModule({
      providers: [{ provide: FLOW_OVERRIDES, useValue: [{ provide: FlowDeletion, useClass: OwnDeletion }] }],
    });
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const flow = fixture.debugElement.query(By.directive(WlFlow)).injector;
    await flow.get(FlowCommands).execute('selection.delete');
    expect(asked).toEqual([{ nodes: [{ id: 'a' }], edges: [] }]);
    expect(() => {
      fixture.destroy();
    }).not.toThrow();
  });

  it('that fails refuses, and the caller hears of it', async () => {
    const { deletion, left } = setup({
      options: {
        beforeDelete: () => {
          throw new Error('offline');
        },
      },
    });
    await expect(deletion.deleteElements({ nodes: [{ id: 'a' }] })).rejects.toThrow('offline');
    expect(left()[0]).toEqual(['a', 'b', 'c']);
  });
});

describe('selection.delete', () => {
  const selected = (): Partial<Setup> => ({
    nodes: [testNode('a', 0, 0, { selected: true }), testNode('b', 200, 0, { selected: true, deletable: false })],
    edges: [{ id: 'ab', source: 'a', target: 'b' }],
  });

  it('is what the key runs, and hides the box around the nodes', async () => {
    const { commands, driver, selection, told, left } = setup(selected());
    selection.setBoxActive(true);
    expect(commands.canExecute('selection.delete')()).toBe(true);
    driver.key('Backspace');
    expect(driver.prevented).toHaveLength(1);
    await settled();
    expect(left()).toEqual([['b'], []]);
    expect(told).toEqual(['transaction', ['edges', 'ab'], ['nodes', 'a'], ['delete', ['a'], ['ab']]]);
    // `b` is still selected.
    expect(selection.nodeIds()).toEqual(['b']);
    expect(selection.boxActive()).toBe(false);
  });

  it('gives a button the same result', async () => {
    const { commands, left } = setup(selected());
    expect(await commands.execute('selection.delete')).toEqual({ nodes: ['a'], edges: ['ab'] });
    expect(left()).toEqual([['b'], []]);
  });

  it('has another key with deleteKeyCode, and none in a text field', () => {
    const { driver, left } = setup({ ...selected(), options: { deleteKeyCode: 'd' } });
    driver.key('Backspace');
    driver.key('Backspace', false);
    driver.key('d', true, { inInput: true });
    driver.key('d', false);
    driver.hold({ control: true });
    driver.key('d', true, { inInput: true });
    driver.key('d', false);
    driver.hold({});
    expect(left()[0]).toEqual(['a', 'b']);
    driver.key('d');
    expect(left()[0]).toEqual(['b']);
  });

  it('cannot run without a selection, and is a tool that asks first', () => {
    const { commands } = setup();
    expect(commands.canExecute('selection.delete')()).toBe(false);
    const tool = commands.list().find(({ id }) => id === 'selection.delete')?.tool;
    expect(tool).toMatchObject({ readOnly: false, consequential: true, untrustedContent: false });
  });

  it('keeps the box when the guard refuses', async () => {
    const { commands, selection } = setup({ ...selected(), options: { beforeDelete: () => false } });
    selection.setBoxActive(true);
    expect(await commands.execute('selection.delete')).toEqual({ nodes: [], edges: [] });
    expect(selection.boxActive()).toBe(true);
  });

  it('tells of a thousand nodes once', async () => {
    const nodes = Array.from({ length: 1000 }, (_, i) => testNode(`n${String(i)}`, i, 0, { selected: true }));
    const { commands, told, left, committed } = setup({ nodes, edges: [{ id: 'e', source: 'n0', target: 'n1' }] });
    await commands.execute('selection.delete');
    expect(left()).toEqual([[], []]);
    expect(told.map((entry) => (typeof entry === 'string' ? entry : (entry as string[])[0]))).toEqual([
      'transaction',
      'edges',
      'nodes',
      'delete',
    ]);
    expect(committed).toHaveLength(1);
  });
});

@Component({ selector: 'app-page', imports: [ShownNodes, WlFlow], template: `<div wlFlow [(appNodes)]="nodes"></div>` })
class Page {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0, { selected: true })]);
}

it('starts on the server without anything of a browser', async () => {
  expect(await renderOnServer(Page)).toContain('wl-flow');
});
