import { Component, ErrorHandler } from '@angular/core';
import type { Node } from '@wireloom/core';
import { create, define, labels, show, turn } from './elements-page.test-d';
import type { HostNode, HostNodeTemplate, WireloomElement } from './types';

const nodes = (): Node[] => [
  { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: { title: 'one' } },
  { id: 'b', type: 'task', position: { x: 300, y: 0 }, data: { title: 'two' } },
];

const add = (parent: Element, tag: string): HTMLElement => parent.appendChild(document.createElement(tag));

const title = (data: Record<string, unknown>) => String(data['title']);

function open(nodeTypes: Record<string, HostNodeTemplate>, errors: unknown[] = []): WireloomElement {
  const handler = { handleError: (error: unknown) => errors.push(error) };
  const element = create(define({ providers: [{ provide: ErrorHandler, useValue: handler }] }).name);
  element.nodes = nodes();
  element.nodeTypes = nodeTypes;
  return element;
}

afterEach(async () => {
  document.body.replaceChildren();
  await turn();
});

it('draws a node, hears of its changes but not of a move, and is told when it goes', async () => {
  const told: string[] = [];
  const gone: string[] = [];
  const element = open({
    task: (at, node) => {
      const { id } = node.props;
      const text = add(at, 'b');
      node.watch(({ data, selected }) => {
        text.textContent = title(data);
        told.push(`${id} ${title(data)} ${String(selected)}`);
      });
      return () => gone.push(id);
    },
  });
  const flow = await show(element);
  expect(labels(element)).toEqual(['one', 'two']);
  told.length = 0;
  await flow.node('a').drag({ x: 30, y: 0 });
  // Pressing a node selects it, dragging it is another change, and where it is is none.
  expect(new Set(told)).toEqual(new Set(['a one true']));
  expect(told.length).toBeLessThan(5);
  told.length = 0;
  element.nodes = element.nodes?.map((node) => (node.id === 'b' ? { ...node, data: { title: '<i>new</i>' } } : node));
  await flow.settle();
  expect(told).toEqual(['b <i>new</i> false']);
  expect(labels(element)).toEqual(['one', '<i>new</i>']);
  element.nodes = element.nodes?.slice(1);
  await flow.settle();
  expect(gone).toEqual(['a']);
  element.remove();
  await turn();
  expect(gone).toEqual(['a', 'b']);
});

it('changes its node through the flow', async () => {
  const drawn = new Map<string, HostNode>();
  const element = open({
    task: (_, node) => {
      drawn.set(node.props.id, node);
    },
  });
  const flow = await show(element);
  drawn.get('a')?.instance.updateNodeData('a', { title: 'mine' });
  await flow.settle();
  expect(drawn.get('a')?.props.data).toEqual({ title: 'mine' });
  expect(element.nodes?.[0]?.data).toEqual({ title: 'mine' });
});

it('has handles that edges start and end at, with the content of the host', async () => {
  const ends: (() => void)[] = [];
  const element = open({
    task: (at, node) => {
      const out = add(at, 'span');
      out.textContent = 'out';
      ends.push(node.handle(out, { type: 'source', position: 'right', id: undefined }));
      node.handle(add(at, 'span'), { type: 'target', position: 'left' });
    },
  });
  const flow = await show(element);
  const handles = [...element.querySelectorAll('.angular-flow__handle')];
  expect(handles.map((handle) => handle.getAttribute('data-nodeid'))).toEqual(['a', 'a', 'b', 'b']);
  expect(handles[0]?.textContent).toBe('out');
  await flow.connect({ source: 'a', target: 'b' });
  expect(element.edges).toMatchObject([{ source: 'a', target: 'b' }]);
  expect(flow.edge(flow.edgeIds()[0] ?? '').endpoints()).toMatchObject({ sourcePosition: 'right' });
  expect(flow.runtime.handles.handlesOf('a')).toHaveLength(2);
  ends[0]?.();
  ends[0]?.();
  await flow.settle();
  expect(flow.runtime.handles.handlesOf('a')).toHaveLength(1);
});

it('has a default handle and can stop to listen', async () => {
  const listener = vi.fn();
  const element = open({
    task: (at, node) => {
      node.handle(add(at, 'span'));
      node.watch(listener)();
    },
  });
  const flow = await show(element);
  expect(element.querySelector('.angular-flow__handle')?.classList.contains('source')).toBe(true);
  expect(listener).toHaveBeenCalledTimes(2);
  element.instance?.updateNodeData('a', { title: 'x' });
  await flow.settle();
  expect(listener).toHaveBeenCalledTimes(2);
});

it('is not drawn again for a new map with the same function, and is for another function', async () => {
  const cleanup = vi.fn();
  const task = vi.fn((at: HTMLElement, node: HostNode) => {
    add(at, 'b').textContent = 'first';
    node.handle(add(at, 'span'));
    return cleanup;
  });
  const element = open({ task });
  const flow = await show(element);
  element.nodeTypes = { task };
  await flow.settle();
  expect(task).toHaveBeenCalledTimes(2);
  element.nodeTypes = { task: (at) => (at.textContent = 'second') };
  await flow.settle();
  expect(cleanup).toHaveBeenCalledTimes(2);
  expect(labels(element)).toEqual(['second', 'second']);
  expect(flow.runtime.handles.handlesOf('a')).toHaveLength(0);
  element.nodeTypes = undefined;
  await flow.settle();
  // Without a type of that name the built-in node is there.
  expect(element.querySelector('wl-host-node')).toBeNull();
});

it('reports an error of the host, and draws the other nodes', async () => {
  const errors: unknown[] = [];
  const element = open(
    {
      task: (at, node) => {
        if (node.props.id === 'a') throw new Error('broken');
        node.watch(({ data }) => {
          at.textContent = title(data);
          if (data['title'] === 'bad') throw new Error('worse');
        });
      },
    },
    errors,
  );
  const flow = await show(element);
  expect(labels(element)).toEqual(['', 'two']);
  element.instance?.updateNodeData('b', { title: 'bad' });
  await flow.settle();
  element.instance?.updateNodeData('b', { title: 'good' });
  await flow.settle();
  expect(labels(element)).toEqual(['', 'good']);
  expect(errors.map(String)).toEqual(['Error: broken', 'Error: worse']);
});

it('stands beside node types that are Angular components', async () => {
  @Component({ selector: 'app-angular-node', template: 'by Angular' })
  class AngularNode {}
  const element = create(define().name);
  element.nodes = [...nodes(), { id: 'c', type: 'angular', position: { x: 0, y: 200 }, data: {} }];
  element.nodeTypes = { task: (at) => (at.textContent = 'by the host'), angular: AngularNode };
  await show(element);
  expect(labels(element)).toEqual(['by the host', 'by the host', 'by Angular']);
});
