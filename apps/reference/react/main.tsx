// The reference: the page of `src/app/app.ts` with @xyflow/react, a flow whose nodes and edges are state of the
// application, as its documentation shows it.
import {
  Controls,
  Handle,
  MiniMap,
  NodeResizer,
  Position,
  ReactFlow,
  addEdge,
  reconnectEdge,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Methods } from '../src/shared/calls';
import { details } from '../src/shared/details';
import '../src/shared/page.css';
import { pageFrom } from '../src/shared/pages';
import { Recorder, type ProbeSource } from '../src/shared/probe';
import { connectionCheck, mergeSettings, type Settings } from '../src/shared/settings';

const { page, settings } = pageFrom(location.search);

const CurrentSettings = createContext<Settings>({});

type LabelNode = Node<{ label: string }>;

function PortsNode({ data }: NodeProps<LabelNode>) {
  return (
    <div className="fixture-node">
      <Handle type="target" position={Position.Left} id="in-1" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Left} id="in-2" style={{ top: '75%' }} />
      {data.label}
      <Handle type="source" position={Position.Right} id="out-1" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Right} id="out-2" style={{ top: '75%' }} />
    </div>
  );
}

function ResizableNode({ data }: NodeProps<LabelNode>) {
  const { resizer } = useContext(CurrentSettings);
  return (
    <div className="fixture-node">
      <NodeResizer
        {...resizer}
        onResizeStart={(_, params) => recorder.log('resizeStart', details.resize(params))}
        onResize={(_, params) => recorder.log('resize', details.resize(params))}
        onResizeEnd={(_, params) => recorder.log('resizeEnd', details.resize(params))}
      />
      <Handle type="target" position={Position.Left} />
      {data.label}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { ports: PortsNode, resizable: ResizableNode };

// Filled in by the component, which owns the state.
const live: Pick<ProbeSource, 'nodes' | 'edges' | 'set'> & { methods: Methods | null } = {
  nodes: () => [],
  edges: () => [],
  set: () => undefined,
  methods: null,
};
const recorder = new Recorder({
  prefix: 'react-flow',
  nodes: () => live.nodes(),
  edges: () => live.edges(),
  set: (next) => live.set(next),
  methods: () => {
    if (!live.methods) throw new Error('The flow has not started.');
    return live.methods;
  },
});

const log = (name: string) => () => recorder.log(name);
const logElement = (name: string) => (_: unknown, element: { id: string }) =>
  recorder.log(name, details.element(element));
const logDrag = (name: string) => (_: unknown, node: Node, nodes: Node[]) =>
  recorder.log(name, details.drag(node, nodes));
const logSelectionDrag = (name: string) => (_: unknown, nodes: Node[]) => recorder.log(name, details.drag(null, nodes));
const logMove = (name: string) => (event: unknown, viewport: { x: number; y: number; zoom: number }) =>
  recorder.log(name, details.move(event, viewport));

/** Every callback that only reports, by the names of our outputs. */
const listeners: ReactFlowProps = {
  onError: (code) => recorder.log('flowError', { code }),
  onMove: logMove('move'),
  onMoveStart: logMove('moveStart'),
  onMoveEnd: logMove('moveEnd'),
  onPaneScroll: log('paneScroll'),
  onPaneClick: log('paneClick'),
  onPaneContextMenu: log('paneContextMenu'),
  onPaneMouseEnter: log('paneMouseEnter'),
  onPaneMouseMove: log('paneMouseMove'),
  onPaneMouseLeave: log('paneMouseLeave'),
  onNodeClick: logElement('nodeClick'),
  onNodeDoubleClick: logElement('nodeDoubleClick'),
  onNodeContextMenu: logElement('nodeContextMenu'),
  onNodeMouseEnter: logElement('nodeMouseEnter'),
  onNodeMouseMove: logElement('nodeMouseMove'),
  onNodeMouseLeave: logElement('nodeMouseLeave'),
  onNodeDragStart: logDrag('nodeDragStart'),
  onNodeDrag: logDrag('nodeDrag'),
  onNodeDragStop: logDrag('nodeDragStop'),
  onSelectionDragStart: logSelectionDrag('selectionDragStart'),
  onSelectionDrag: logSelectionDrag('selectionDrag'),
  onSelectionDragStop: logSelectionDrag('selectionDragStop'),
  onEdgeClick: logElement('edgeClick'),
  onEdgeDoubleClick: logElement('edgeDoubleClick'),
  onEdgeContextMenu: logElement('edgeContextMenu'),
  onEdgeMouseEnter: logElement('edgeMouseEnter'),
  onEdgeMouseMove: logElement('edgeMouseMove'),
  onEdgeMouseLeave: logElement('edgeMouseLeave'),
  onConnectStart: (_, params) => recorder.log('connectStart', details.connectStart(params)),
  onConnectEnd: (_, state) => recorder.log('connectEnd', details.connectEnd(state)),
  onClickConnectStart: (_, params) => recorder.log('clickConnectStart', details.connectStart(params)),
  onClickConnectEnd: (_, state) => recorder.log('clickConnectEnd', details.connectEnd(state)),
  onSelectionChange: ({ nodes, edges }) => recorder.log('selectionChange', details.elements(nodes, edges)),
  onSelectionStart: log('selectionStart'),
  onSelectionEnd: log('selectionEnd'),
  onSelectionContextMenu: (_, nodes) => recorder.log('selectionContextMenu', details.elements(nodes, [])),
  onNodesDelete: (nodes) => recorder.log('nodesDelete', details.elements(nodes, [])),
  onEdgesDelete: (edges) => recorder.log('edgesDelete', details.elements([], edges)),
  onDelete: ({ nodes, edges }) => recorder.log('delete', details.elements(nodes, edges)),
};

function App() {
  const [current, setCurrent] = useState(() => mergeSettings(page.settings, settings));
  const [nodes, , applyNodeChanges] = useNodesState<Node>(structuredClone(page.nodes) as unknown as Node[]);
  const [edges, setEdges, applyEdgeChanges] = useEdgesState<Edge>(structuredClone(page.edges) as unknown as Edge[]);

  const now = useRef({ nodes, edges });
  now.current = { nodes, edges };
  live.nodes = () => now.current.nodes;
  live.edges = () => now.current.edges;
  live.set = (next) => setCurrent((before) => mergeSettings(before, next));

  // Only the names of the settings and their values are React Flow's; its enums are these strings.
  const flow = (current.flow ?? {}) as ReactFlowProps;
  const isValidConnection = useMemo(() => connectionCheck(current.rule), [current.rule]);

  // The listener is the switch there, the option is the switch here (docs/architecture/public-api.md).
  const reconnect: ReactFlowProps = flow.edgesReconnectable
    ? {
        onReconnect: (oldEdge, connection) => {
          recorder.log('reconnect', { edge: oldEdge.id, ...details.connection(connection) });
          setEdges((all) => reconnectEdge(oldEdge, connection, all));
        },
        onReconnectStart: (_, edge, handleType) =>
          recorder.log('reconnectStart', details.reconnectStart(edge, handleType)),
        onReconnectEnd: (_, edge, handleType, state) =>
          recorder.log('reconnectEnd', { ...details.reconnectStart(edge, handleType), ...details.connectEnd(state) }),
      }
    : {};

  return (
    <CurrentSettings.Provider value={current}>
      <div className="page">
        <ReactFlow
          // This library has no attribution (docs/adr/0033, row 66), and the link would be one more stop of the Tab key.
          proOptions={{ hideAttribution: true }}
          {...flow}
          {...listeners}
          {...reconnect}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          isValidConnection={isValidConnection}
          onInit={(instance) => {
            live.methods = instance;
          }}
          onNodesChange={(changes) => {
            recorder.logChanges('node', changes);
            applyNodeChanges(changes);
          }}
          onEdgesChange={(changes) => {
            recorder.logChanges('edge', changes);
            applyEdgeChanges(changes);
          }}
          onConnect={(connection) => {
            recorder.log('connect', details.connection(connection));
            setEdges((all) => addEdge(connection, all));
          }}
        >
          {page.controls && <Controls fitViewOptions={flow.fitViewOptions} />}
          {page.minimap && <MiniMap {...current.minimap} />}
        </ReactFlow>
      </div>
    </CurrentSettings.Provider>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
