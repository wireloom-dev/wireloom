/*
 * What `toObject()` of @xyflow/react 13.0.3 returned for a flow with a group, a child, a node with a
 * declared handle and a labelled smooth step edge. Pasted as printed (JSON made TypeScript), so that
 * the type annotation below is the test: it compiles without a cast.
 */
import type { Edge, Node, Viewport } from '../model/index.js';

export const savedFlow: { nodes: Node[]; edges: Edge[]; viewport: Viewport } = {
  nodes: [
    {
      id: 'group',
      type: 'group',
      position: { x: 0, y: 0 },
      data: {},
      style: { width: 300, height: 200 },
      measured: { width: 150, height: 40 },
    },
    {
      id: 'a',
      type: 'input',
      position: { x: 10, y: 20 },
      data: { label: 'A' },
      parentId: 'group',
      extent: 'parent',
      expandParent: true,
      sourcePosition: 'right',
      className: 'first',
      selected: true,
      measured: { width: 150, height: 40 },
    },
    {
      id: 'b',
      position: { x: 400, y: 100 },
      data: { label: 'B' },
      targetPosition: 'left',
      draggable: false,
      ariaRole: 'button',
      domAttributes: { tabIndex: 0 },
      zIndex: 2,
      origin: [0.5, 0.5],
      handles: [{ type: 'target', position: 'left', x: 0, y: 15, width: 6, height: 6 }],
      measured: { width: 150, height: 40 },
    },
  ],
  edges: [
    {
      id: 'a-b',
      source: 'a',
      target: 'b',
      type: 'smoothstep',
      animated: true,
      label: 'go',
      labelShowBg: true,
      labelBgPadding: [4, 2],
      labelStyle: { fontWeight: 700 },
      markerEnd: { type: 'arrowclosed', width: 20, height: 20 },
      pathOptions: { offset: 10, borderRadius: 4 },
      reconnectable: 'target',
      data: { weight: 1 },
    },
  ],
  viewport: { x: 0, y: 0, zoom: 1 },
};
