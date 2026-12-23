/** Upstream reference for the rules of resizing a node. */
import type { ControlPosition, CoordinateExtent, NodeOrigin, XYPosition } from '@xyflow/system';
import { systemSource } from './load';

export { ResizeControlVariant, XY_RESIZER_HANDLE_POSITIONS, XY_RESIZER_LINE_POSITIONS } from '@xyflow/system';

/** Which dimensions a resize control changes. */
export interface ControlDirection {
  isHorizontal: boolean;
  isVertical: boolean;
  affectsX: boolean;
  affectsY: boolean;
}

/** The node and the pointer at the moment a resize starts. */
export interface ResizeStart extends XYPosition {
  width: number;
  height: number;
  pointerX: number;
  pointerY: number;
  aspectRatio: number;
}

const utils = await systemSource<{
  getResizeDirection: (params: {
    width: number;
    prevWidth: number;
    height: number;
    prevHeight: number;
    affectsX: boolean;
    affectsY: boolean;
  }) => [number, number];
  getControlDirection: (position: ControlPosition) => ControlDirection;
  getDimensionsAfterResize: (
    start: ResizeStart,
    direction: ControlDirection,
    pointer: XYPosition & { xSnapped: number; ySnapped: number },
    boundaries: { minWidth: number; maxWidth: number; minHeight: number; maxHeight: number },
    keepAspectRatio: boolean,
    nodeOrigin: NodeOrigin,
    extent?: CoordinateExtent,
    childExtent?: CoordinateExtent,
  ) => XYPosition & { width: number; height: number };
}>('xyresizer/utils.ts');

export const { getResizeDirection, getControlDirection, getDimensionsAfterResize } = utils;
