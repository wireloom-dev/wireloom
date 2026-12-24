import { addEdge, applyEdgeChanges, applyNodeChanges } from '@wireloom/kernel';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

function Port({ node, type, position }) {
  const element = useRef(null);
  useEffect(() => node.handle(element.current, { type, position }), [node, type, position]);
  return <div ref={element} />;
}

function Task({ node, id, data, selected }) {
  const finish = () => node.instance.updateNodeData(id, { done: !data.done });
  return (
    <div className="task" style={{ fontWeight: selected ? 'bold' : 'normal' }}>
      <Port node={node} type="target" position="left" />
      {data.title}
      <input type="checkbox" aria-label={`${data.title} is done`} checked={!!data.done} onChange={finish} />
      <Port node={node} type="source" position="right" />
    </div>
  );
}

/** Any component as a node type. A constant outside of the component, as in React Flow. */
const nodeTypes = {
  task(element, node) {
    const root = createRoot(element);
    node.watch((props) => root.render(<Task node={node} {...props} />));
    return () => root.unmount();
  },
};

const first = [
  { id: 'plan', type: 'task', position: { x: 0, y: 0 }, data: { title: 'Plan' } },
  { id: 'build', type: 'task', position: { x: 250, y: 100 }, data: { title: 'Build' } },
];

function Editor() {
  const [nodes, setNodes] = useState(first);
  const [edges, setEdges] = useState([]);
  const flow = useRef(null);

  const add = () => {
    const id = `task-${nodes.length}`;
    setNodes([...nodes, { id, type: 'task', position: { x: 0, y: 200 }, data: { title: id } }]);
  };
  return (
    <>
      <button onClick={add}>Add a task</button>
      <button onClick={() => flow.current.instance.fitView()}>Show all</button>
      <output>{`${nodes.length} nodes, ${edges.length} edges, the first at ${Math.round(nodes[0].position.x)}`}</output>
      <wire-loom-element
        ref={flow}
        controlled
        fitView
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onnodeChanges={({ detail }) => setNodes((now) => applyNodeChanges(now, detail))}
        onconnect={({ detail }) => setEdges((now) => addEdge(detail, now))}
        onedgeChanges={({ detail }) => setEdges((now) => applyEdgeChanges(now, detail))}
      />
    </>
  );
}

createRoot(document.getElementById('app')).render(<Editor />);
