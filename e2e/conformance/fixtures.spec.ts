import { expect, test } from '@playwright/test';
import {
  applyNodeChanges,
  dragSession,
  indexChildren,
  infiniteExtent,
  resolveNodeGeometry,
  toInternalNode,
  type DragState,
  type Node,
  type NodeGeometry,
  type PointerSample,
} from '@wireloom/kernel';
import { TOLERANCE } from './compare';
import { toTrace, type Recording } from './recording';
import { readRecordings } from './reference';

// The recordings are plain data, so a session of the kernel can be held against React Flow without any page.

const recordings = readRecordings('drag');
/** One node, from the press to the release, in a viewport that stands still. */
const drags = [
  'one node',
  'in a zoomed viewport',
  'on the grid',
  'inside the extent of the flow',
  'inside its own extent',
  'inside its parent',
  'a parent with its children',
  'expands its parent to the right',
  'expands its parent to the left',
  'with another origin',
];

/** Where the kernel puts the nodes after every input. */
function throughKernel({ graph, settings: { flow = {} }, inputs, window }: Recording, nodeId: string) {
  let nodes = graph.nodes.map((node) => ({
    ...node,
    measured: { width: node.width, height: node.height },
  })) as unknown as Node[];
  const { nodeOrigin = [0, 0], nodeExtent = infiniteExtent } = flow;
  const context = (): Parameters<typeof dragSession.start>[1] => {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const resolve = (node: Node): NodeGeometry => {
      const parent = byId.get(node.parentId ?? '');
      return resolveNodeGeometry(node, parent && resolve(parent), {
        nodeOrigin,
        nodeExtent,
        elevateNodesOnSelect: true,
        zIndexMode: 'basic',
      });
    };
    const children = indexChildren(nodes);
    return {
      viewport: flow.defaultViewport ?? { x: 0, y: 0, zoom: 1 },
      geometry: {
        nodes: new Map(nodes.map((node) => [node.id, toInternalNode(node, resolve(node))])),
        children: (id) => children.get(id) ?? [],
        size: window,
      },
      options: {
        nodesDraggable: true,
        nodeDragThreshold: 1,
        multiSelectionActive: false,
        autoPanOnNodeDrag: false,
        autoPanSpeed: 15,
        snapToGrid: flow.snapToGrid ?? false,
        snapGrid: flow.snapGrid ?? [15, 15],
        nodeExtent,
        nodeOrigin,
      },
    };
  };

  let state: DragState | null = null;
  const positions = [nodes.map(({ position }) => position)];
  for (const [time, input] of inputs.entries()) {
    if (input.type === 'down' || input.type === 'move' || input.type === 'up') {
      const at = { x: input.x, y: input.y };
      const sample: PointerSample = {
        kind: 'pointer',
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        buttons: input.type === 'up' ? 0 : 1,
        client: at,
        container: at,
        flow: at,
        modifiers: { shift: false, control: false, alt: false, meta: false },
        time,
        target: {},
      };
      let step: ReturnType<typeof dragSession.start> = null;
      if (input.type === 'down') step = dragSession.start({ nodeId, sample }, context());
      else if (state) step = dragSession[input.type === 'up' ? 'end' : 'move'](state, sample, context());
      if (step) {
        state = step.state;
        for (const effect of step.effects) {
          if (effect.type === 'changes') nodes = applyNodeChanges(nodes, effect.nodeChanges);
        }
      }
    }
    positions.push(nodes.map(({ position }) => position));
  }
  return positions;
}

test.describe('the recordings of drags, without a page', () => {
  for (const name of drags) {
    test(name, () => {
      const recording = recordings.find(({ scenario }) => scenario.name === `drag: ${name}`);
      if (!recording) throw new Error('It is not among the fixtures.');
      const [step] = recording.scenario.steps;
      const place = step?.kind === 'pointer' ? step.path[0] : undefined;
      if (!place || !('node' in place)) throw new Error('It does not begin on a node.');

      const ours = throughKernel(recording, place.node);
      const { frames } = toTrace(recording);
      expect(ours).toHaveLength(frames.length);
      expect(ours.at(-1)).not.toEqual(ours[0]);
      for (const [index, { nodes }] of frames.entries()) {
        for (const [order, { id, position }] of nodes.entries()) {
          const at = ours[index]?.[order];
          expect(Math.abs((at?.x ?? NaN) - position.x), `x of ${id} in frame ${String(index)}`).toBeLessThan(TOLERANCE);
          expect(Math.abs((at?.y ?? NaN) - position.y), `y of ${id} in frame ${String(index)}`).toBeLessThan(TOLERANCE);
        }
      }
    });
  }
});
