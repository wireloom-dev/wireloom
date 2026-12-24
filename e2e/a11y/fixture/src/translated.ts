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
};
