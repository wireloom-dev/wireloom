import type { FlowMessages } from '@wireloom/core';

/** Every message of the library, replaced. None of the default words is in them. */
export const translated: FlowMessages = {
  'node.a11yDescription.default': 'QQ knoten',
  'node.a11yDescription.keyboardDisabled': 'QQ knoten ohne tasten',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) => `QQ bewegt ${direction} ${String(x)} ${String(y)}`,
  'edge.a11yDescription.default': 'QQ kante',
  'controls.ariaLabel': 'QQ leiste',
  'controls.zoomIn.ariaLabel': 'QQ näher',
  'controls.zoomOut.ariaLabel': 'QQ ferner',
  'controls.fitView.ariaLabel': 'QQ einpassen',
  'controls.interactive.ariaLabel': 'QQ sperren',
  'minimap.ariaLabel': 'QQ karte',
  'handle.ariaLabel': 'QQ anschluss',
  'flow.ariaLabel': 'QQ plan',
  'attribution.ariaLabel': 'QQ herkunft: xyflow',
  'node.ariaLabel': ({ id }) => `QQ knoten ${id}`,
  'node.ariaRoleDescription': 'QQ knoten',
  'edge.ariaLabel': ({ id }) => `QQ kante ${id}`,
  'edge.ariaRoleDescription': 'QQ kante',
  'selection.ariaLabel': 'QQ auswahl',
  'selection.ariaLiveMessage': ({ nodes, edges }) => `QQ gewählt ${String(nodes)} ${String(edges)}`,
  'connect.ariaLiveMessage': ({ source, target }) => `QQ verbunden ${source} ${target}`,
  'delete.ariaLiveMessage': ({ nodes, edges }) => `QQ gelöscht ${String(nodes)} ${String(edges)}`,
  'controls.zoom.ariaLiveMessage': ({ zoom }) => `QQ größe ${zoom.toFixed(1)}`,
  'command.selection.delete': 'QQ weg',
};
