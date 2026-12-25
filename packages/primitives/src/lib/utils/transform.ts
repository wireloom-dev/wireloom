import type { Viewport, XYPosition } from '@wireloom/kernel';

/** The CSS transform that moves something to a place. */
export const translate = ({ x, y }: Readonly<XYPosition>): string => `translate(${String(x)}px, ${String(y)}px)`;

/** The CSS transform of what is in the viewport. */
export const viewportTransform = (viewport: Readonly<Viewport>): string =>
  `${translate(viewport)} scale(${String(viewport.zoom)})`;
