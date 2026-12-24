/*
 * Public API of @wireloom/plugins/shapes: shapes, notes, annotations and text as node types.
 */
import type { Type } from '@angular/core';
import { shapeTypes, type ShapeType } from './outlines';
import { ShapeNode } from './shape-node';

export { provideShapeLabels, type ShapeLabels } from './labels';
export { shapeHandles, shapeOutline, type ShapeAnchor, type ShapeOutline, type ShapeType } from './outlines';
export { ShapeNode, type ShapeData, type ShapeNodeType } from './shape-node';

/**
 * The node types of the shapes, for `[nodeTypes]` of the flow. Spread it into the types of the application.
 *
 * @example
 * ```html
 * <wire-loom [nodeTypes]="shapeNodeTypes" [(nodes)]="nodes" />
 * ```
 */
export const shapeNodeTypes: Readonly<Record<ShapeType, Type<ShapeNode>>> = /* @__PURE__ */ Object.fromEntries(
  shapeTypes.map((type) => [type, ShapeNode] as const),
) as Record<ShapeType, Type<ShapeNode>>;
