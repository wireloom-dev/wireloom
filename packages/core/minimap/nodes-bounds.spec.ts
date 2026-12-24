import { signal } from '@angular/core';
import { getBoundsOfRects, type Node, type NodeGeometry } from '@wireloom/kernel';
import { NodesState } from '@wireloom/primitives';
import { createFlowInjector, gridNodes, testNode } from '../../primitives/src/lib/testing-internal';
import { nodesBounds } from './nodes-bounds';

function setup() {
  const nodes = createFlowInjector().get(NodesState);
  const value = signal<readonly Node[]>([]);
  nodes.connectArray({
    value,
    initial: signal(undefined),
    write: (next) => {
      value.set(next);
    },
  });
  return { nodes, bounds: nodesBounds(nodes) };
}

describe('nodesBounds', () => {
  it('is around the nodes that are not hidden, and null without one', () => {
    const { nodes, bounds } = setup();
    expect(bounds()).toBeNull();
    nodes.setNodes([testNode('a', 10, 20), testNode('b', -50, 200), testNode('c', 900, 900, { hidden: true })]);
    expect(bounds()).toEqual({ x: -50, y: 20, width: 160, height: 220 });
    nodes.setNodes((all) => all.map((node) => ({ ...node, hidden: true })));
    expect(bounds()).toBeNull();
  });

  it('is the same as one around all of them, whatever moves in whichever group', () => {
    const { nodes, bounds } = setup();
    nodes.setNodes(gridNodes(250));
    const expected = () =>
      nodes
        .list()
        .map(({ position }) => ({ ...position, width: 100, height: 40 }))
        .reduce(getBoundsOfRects);
    expect(bounds()).toEqual(expected());
    for (const [id, x] of [
      ['n249', 5000],
      ['n0', -300],
      ['n249', 0],
    ] as const) {
      nodes.updateNode(id, { position: { x, y: 0 } });
      expect(bounds()).toEqual(expected());
    }
  });

  it('reads the group of a node that moved and no other', () => {
    const { nodes, bounds } = setup();
    nodes.setNodes(gridNodes(1000));
    const reads: string[] = [];
    const geometry = nodes.geometry.bind(nodes);
    vi.spyOn(nodes, 'geometry').mockImplementation((id): NodeGeometry | undefined => {
      reads.push(id);
      return geometry(id);
    });
    bounds();
    reads.length = 0;
    nodes.updateNode('n512', { position: { x: 1, y: 1 } });
    bounds();
    expect(reads.length).toBeLessThanOrEqual(100);
    expect(reads).toContain('n512');
  });
});
