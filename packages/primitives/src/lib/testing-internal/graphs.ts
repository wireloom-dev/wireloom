import type { Edge, Node } from '@wireloom/kernel';

const size = { width: 100, height: 40 };

/** A node with a size, so it needs no layout. */
export function testNode(id: string, x: number, y: number, fields: Partial<Node> = {}): Node {
  return {
    id,
    position: { x, y },
    data: { label: id },
    ...size,
    handles: [
      { type: 'target', position: 'top', x: 49, y: 0, width: 2, height: 2 },
      { type: 'source', position: 'bottom', x: 49, y: 38, width: 2, height: 2 },
    ],
    ...fields,
  };
}

/** `n0` to `n<count - 1>` in rows of ten. */
export function gridNodes(count: number): Node[] {
  return Array.from({ length: count }, (_, i) =>
    testNode(`n${i.toString()}`, (i % 10) * 150, Math.floor(i / 10) * 100),
  );
}

/** Edges `e0`, `e1`, … from each node to the next one. */
export function chainEdges(nodes: readonly Node[]): Edge[] {
  return nodes.slice(1).map((node, i) => ({ id: `e${i.toString()}`, source: `n${i.toString()}`, target: node.id }));
}

/** A group `group` with the children `a` and `b`, a grandchild `a1` in `a`, and `free` outside. */
export function nestedNodes(): Node[] {
  return [
    testNode('group', 100, 100, { width: 400, height: 300, type: 'group' }),
    testNode('a', 20, 20, { parentId: 'group', width: 200, height: 200 }),
    testNode('a1', 10, 10, { parentId: 'a' }),
    testNode('b', 250, 20, { parentId: 'group', extent: 'parent' }),
    testNode('free', 600, 0),
  ];
}
