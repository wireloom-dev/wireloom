// What goes into the bundle: the element, the parts and plugins your editor needs, and the styles.
import '@wireloom/core/styles/style.css';
import { Background } from '@wireloom/core/background';
import { Controls } from '@wireloom/core/controls';
import { MiniMap } from '@wireloom/core/minimap';
import { defineWireloomElement } from '@wireloom/elements';
import { WlHistory } from '@wireloom/plugins/history';

defineWireloomElement('wire-loom-element', {
  parts: [Background, Controls, [MiniMap, { pannable: true }]],
  plugins: [WlHistory],
});
