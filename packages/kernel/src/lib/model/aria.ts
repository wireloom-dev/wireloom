import type { XYPosition } from './geometry.js';

// system:utils/constants.ts:45, with the texts of a node under the keys they have since @xyflow/react 13.1.0
/** Every text a screen reader hears, with the upstream keys. */
export const defaultAriaLabelConfig = {
  'node.a11yDescription.keyboardDisabled':
    'Press enter or space to select a node. Press delete to remove it and escape to cancel.',
  'node.a11yDescription.default':
    'Press enter or space to select a node. You can then use the arrow keys to move the node around. Press delete to remove it and escape to cancel.',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }: { direction: string; x: number; y: number }): string =>
    `Moved selected node ${direction}. New position, x: ${String(x)}, y: ${String(y)}`,
  'edge.a11yDescription.default':
    'Press enter or space to select an edge. You can then press delete to remove it or escape to cancel.',
  'controls.ariaLabel': 'Control Panel',
  'controls.zoomIn.ariaLabel': 'Zoom In',
  'controls.zoomOut.ariaLabel': 'Zoom Out',
  'controls.fitView.ariaLabel': 'Fit View',
  'controls.interactive.ariaLabel': 'Toggle Interactivity',
  'minimap.ariaLabel': 'Mini Map',
  'handle.ariaLabel': 'Handle',

  // Not in upstream's table: what it says in English only, and what it does not say (docs/adr/0033, 67 and 69).
  'flow.ariaLabel': 'Flow',
  'attribution.ariaLabel': 'xyflow attribution',
  'node.ariaLabel': ({ id }: { id: string }): string => `Node ${id}`,
  'node.ariaRoleDescription': 'node',
  'edge.ariaLabel': (edge: { id: string; source: string; target: string }): string =>
    `Edge from ${edge.source} to ${edge.target}`,
  'edge.ariaRoleDescription': 'edge',
  'selection.ariaLabel': 'Selected nodes',
  'selection.ariaLiveMessage': ({ nodes, edges }: { nodes: number; edges: number }): string =>
    `Selected nodes: ${String(nodes)}, edges: ${String(edges)}`,
  'connect.ariaLiveMessage': ({ source, target }: { source: string; target: string }): string =>
    `Connected ${source} to ${target}`,
  'delete.ariaLiveMessage': ({ nodes, edges }: { nodes: number; edges: number }): string =>
    `Deleted nodes: ${String(nodes)}, edges: ${String(edges)}`,
  'controls.zoom.ariaLiveMessage': ({ zoom }: { zoom: number }): string => `Zoom ${String(Math.round(zoom * 100))}%`,
};

/**
 * The texts an application may replace. `command.<id>` is the name of a command where a button has no other; without
 * it that is the title of the command, in English.
 */
export type AriaLabelConfig = typeof defaultAriaLabelConfig & Readonly<Partial<Record<`command.${string}`, string>>>;

/**
 * What the message `node.a11yDescription.ariaLiveMessage` is told about a node that was moved with a key.
 *
 * @param step - how far it was to move, along one axis
 * @param position - where it is now
 * @returns the direction in the words of upstream, `left`, `right`, `up` or `down`, and the position in whole numbers
 */
export function getMoveMessage(
  { x, y }: Readonly<XYPosition>,
  position: Readonly<XYPosition>,
): { direction: string } & XYPosition {
  return {
    direction: x === 0 ? (y < 0 ? 'up' : 'down') : x < 0 ? 'left' : 'right',
    // Not -0, which a message that formats numbers would show.
    x: Math.trunc(position.x) || 0,
    y: Math.trunc(position.y) || 0,
  };
}
