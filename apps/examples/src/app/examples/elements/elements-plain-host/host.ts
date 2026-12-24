import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import type { Edge, Node } from '@wireloom/core';
import { defineWireloomElement, type HostNodeTemplate, type WireloomElement } from '@wireloom/elements';

type Task = Node<{ title: string; done?: boolean }, 'task'>;

const add = <Tag extends keyof HTMLElementTagNameMap>(parent: Element, tag: Tag, text = '') => {
  const element = parent.appendChild(document.createElement(tag));
  element.textContent = text;
  return element;
};

/** Draws a task: a checkbox, its title and two handles. */
const task: HostNodeTemplate<Task> = (element, node) => {
  element.className = 'plain-task';
  node.handle(add(element, 'span'), { type: 'target', position: 'left' });
  const label = add(element, 'label');
  const checkbox = add(label, 'input');
  checkbox.type = 'checkbox';
  const title = add(label, 'span');
  node.handle(add(element, 'span'), { type: 'source', position: 'right' });

  // From the node and not from the checkbox: the click selects the node too, and `watch` may have set it back by now.
  checkbox.onchange = () => {
    node.instance.updateNodeData(node.props.id, { done: !node.props.data.done });
  };
  node.watch(({ data }) => {
    checkbox.checked = data.done ?? false;
    title.textContent = data.title;
  });
};

const nodes: Task[] = [
  { id: 'plan', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Plan', done: true } },
  { id: 'build', type: 'task', position: { x: 220, y: 80 }, data: { title: 'Build' } },
  { id: 'ship', type: 'task', position: { x: 440, y: 0 }, data: { title: 'Ship' } },
];
const edges: Edge[] = [
  { id: 'plan-build', source: 'plan', target: 'build' },
  { id: 'build-ship', source: 'build', target: 'ship' },
];

/** Builds the page of a host in an empty element. */
export function startHost(page: HTMLElement): void {
  defineWireloomElement('wire-loom-element', { parts: [Background, Controls] });

  const bar = add(page, 'p');
  const button = add(bar, 'button', 'Add a task');
  const state = add(bar, 'output');
  const flow = document.createElement('wire-loom-element') as WireloomElement<Task>;
  flow.nodes = nodes;
  flow.edges = edges;
  flow.nodeTypes = { task };
  flow.fitView = true;

  const show = () => {
    const tasks = flow.nodes ?? [];
    const done = tasks.filter(({ data }) => data.done).length;
    state.textContent = `${String(done)} of ${String(tasks.length)} tasks done, ${String(flow.edges?.length)} edges`;
  };
  flow.addEventListener('nodesChange', show);
  flow.addEventListener('edgesChange', show);
  button.type = 'button';
  button.onclick = () => {
    const id = `task-${String((flow.nodes ?? []).length)}`;
    flow.nodes = [...(flow.nodes ?? []), { id, type: 'task', position: { x: 0, y: 160 }, data: { title: id } }];
    show();
  };
  show();
  page.append(flow);
}
