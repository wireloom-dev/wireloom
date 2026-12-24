import { signal } from '@angular/core';
import type { NodeHandle } from '@wireloom/core';

const [width, height] = [140, 50];

/** Where the stylesheet puts the handles of the headless nodes, see `.dot`. */
export const handles: NodeHandle[] = [
  { type: 'target', position: 'left', x: -5, y: 20, width: 10, height: 10 },
  { type: 'source', position: 'right', x: width - 5, y: 20, width: 10, height: 10 },
];

/** The tasks of an application, which knows nothing of nodes. */
export function tasks() {
  return [
    { id: 'one', x: 0, y: 0 },
    { id: 'two', x: 280, y: 120 },
    { id: 'three', x: 560, y: 0 },
  ].map(({ id, x, y }) => ({
    id,
    position: signal({ x, y }),
    selected: signal(false),
    width: signal(width),
    height: signal(height),
    handles,
  }));
}

export interface Link {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

export const links = (): Link[] => [
  { id: 'one-two', from: 'one', to: 'two' },
  { id: 'two-three', from: 'two', to: 'three' },
];
