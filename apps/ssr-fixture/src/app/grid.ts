import type { Edge, Node } from '@wireloom/core';
import { box } from './graph';

const columns = 10;
const rows = 6;

/** 60 nodes in rows, with everything a browser would measure. The container of a page shows a few of them. */
export const gridNodes = (): Node[] =>
  Array.from({ length: columns * rows }, (_, at) =>
    box(`n${String(at)}`, (at % columns) * 200, Math.floor(at / columns) * 160),
  );

/** From each node to the one below. */
export const gridEdges = (): Edge[] =>
  Array.from({ length: columns * (rows - 1) }, (_, at) => ({
    id: `e${String(at)}`,
    source: `n${String(at)}`,
    target: `n${String(at + columns)}`,
  }));
