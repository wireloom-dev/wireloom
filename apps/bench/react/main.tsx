// The reference: the page of `src/app/app.ts` with @xyflow/react, written the way its documentation advises for
// large graphs: node types outside of the component and memoised, handlers that never change.
import {
  Handle,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { memo, useCallback, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/shared/bench.css';
import type { BenchData } from '../src/shared/graph';
import { createPage, pageOptions, selectAll, updateOne } from '../src/shared/page';
import { installRecorder } from '../src/shared/recorder';

installRecorder();

const { documents, viewport } = createPage(pageOptions(location.search));

const BenchNode = memo(function BenchNode({ data }: NodeProps<Node<BenchData>>) {
  return (
    <div className="bench-node">
      <Handle type="target" position={Position.Top} />
      {data.label}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
});

const nodeTypes = { bench: BenchNode };

function App() {
  const [mounted, setMounted] = useState(false);
  // Their handlers are stable.
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(documents[0].nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(documents[0].edges);
  const shown = useRef<0 | 1>(0);
  const step = useRef(0);
  const selected = useRef(false);

  const mount = useCallback(() => setMounted((now) => !now), []);
  const replace = useCallback(() => {
    shown.current = shown.current === 0 ? 1 : 0;
    setNodes(documents[shown.current].nodes);
    setEdges(documents[shown.current].edges);
  }, [setNodes, setEdges]);
  const update = useCallback(() => {
    const now = step.current++;
    setNodes((all) => updateOne(all, now));
  }, [setNodes]);
  const select = useCallback(() => {
    const all = (selected.current = !selected.current);
    setNodes((nodes) => selectAll(nodes, all));
    setEdges((edges) => selectAll(edges, all));
  }, [setNodes, setEdges]);

  return (
    <>
      <div className="bench-toolbar">
        <button type="button" data-action="mount" onClick={mount}>
          Mount
        </button>
        <button type="button" data-action="replace" onClick={replace}>
          Replace
        </button>
        <button type="button" data-action="update" onClick={update}>
          Update
        </button>
        <button type="button" data-action="select" onClick={select}>
          Select
        </button>
      </div>
      <div className="bench-pane">
        {mounted && (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            nodeTypes={nodeTypes}
            defaultViewport={viewport}
            minZoom={0.01}
          />
        )}
      </div>
    </>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
