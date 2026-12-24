/* global document */
const flow = document.getElementById('flow');

flow.nodes = [
  { id: 'plan', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Plan' } },
  { id: 'build', type: 'task', position: { x: 250, y: 100 }, data: { title: 'Build' } },
];
flow.edges = [{ id: 'plan-build', source: 'plan', target: 'build' }];
flow.nodeTypes = { task };

/** Draws a node of the type `task`. */
function task(element, node) {
  const title = document.createElement('button');
  title.className = 'nodrag';
  title.onclick = () => node.instance.updateNodeData(node.props.id, { done: !node.props.data.done });
  const [target, source] = [document.createElement('span'), document.createElement('span')];
  element.className = 'task';
  element.append(target, title, source);

  // Now, and after each change of the node.
  node.watch(({ data }) => {
    title.textContent = data.done ? `${data.title} (done)` : data.title;
  });
  node.handle(target, { type: 'target', position: 'left' });
  node.handle(source, { type: 'source', position: 'right' });
}

// An edit of the user. `flow.nodes` is the same array.
flow.addEventListener('nodesChange', ({ detail: nodes }) => {
  const { x, y } = nodes[0].position;
  document.getElementById('saved').textContent = `${nodes.length} nodes, the first at ${Math.round(x)}, ${Math.round(y)}`;
});

document.getElementById('add').onclick = () => {
  const id = `task-${flow.nodes.length}`;
  flow.nodes = [...flow.nodes, { id, type: 'task', position: { x: 0, y: 200 }, data: { title: id } }];
};
document.getElementById('fit').onclick = () => flow.instance.fitView({ padding: 0.2 });
