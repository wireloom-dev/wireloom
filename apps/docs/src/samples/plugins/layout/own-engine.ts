import type { LayoutEngine } from '@wireloom/layout';

/** Puts the nodes into rows, in their order. */
export function rowsEngine(columns: number): LayoutEngine {
  return {
    layout: ({ nodes, nodeSpacing, layerSpacing }) => {
      const width = Math.max(...nodes.map((node) => node.width)) + nodeSpacing;
      const height = Math.max(...nodes.map((node) => node.height)) + layerSpacing;
      return {
        positions: nodes.map(({ id }, index) => ({
          id,
          x: (index % columns) * width,
          y: Math.floor(index / columns) * height,
        })),
      };
    },
  };
}
