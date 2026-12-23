/** Upstream reference for the rules of a node drag. */
import type { InternalNodeBase, NodeBase, NodeDragItem, NodeLookup, SnapGrid, XYPosition } from '@xyflow/system';
import { systemSource } from './load';

export { calcAutoPan, calculateNodePosition, getEventPosition, getPointerPosition, snapPosition } from '@xyflow/system';

const utils = await systemSource<{
  isParentSelected: (node: NodeBase, nodeLookup: NodeLookup) => boolean;
  getDragItems: (
    nodeLookup: Map<string, InternalNodeBase>,
    nodesDraggable: boolean,
    mousePosition: XYPosition,
    nodeId?: string,
    onlyDragNode?: boolean,
  ) => Map<string, NodeDragItem>;
  getEventHandlerParams: (params: {
    nodeId?: string;
    dragItems: Map<string, NodeDragItem>;
    nodeLookup: Map<string, InternalNodeBase>;
    dragging?: boolean;
  }) => [NodeBase, NodeBase[]];
  calculateSnapOffset: (params: {
    dragItems: Map<string, NodeDragItem>;
    snapGrid: SnapGrid;
    x: number;
    y: number;
  }) => XYPosition | null;
}>('xydrag/utils.ts');

export const { isParentSelected, getDragItems, getEventHandlerParams, calculateSnapOffset } = utils;
