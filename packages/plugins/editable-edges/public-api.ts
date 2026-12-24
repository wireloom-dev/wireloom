/*
 * Public API of @wireloom/plugins/editable-edges: edges with control points the user can edit.
 */
export { type EdgePointLabels } from './labels';
export { bezierPath, catmullRomPath, editableEdgePaths, linearPath } from './paths';
export { carryPoints, type EdgeEnds } from './points';
export { WlEditableEdges, type AddEdgePoint, type EdgePointRef } from './wl-editable-edges';
