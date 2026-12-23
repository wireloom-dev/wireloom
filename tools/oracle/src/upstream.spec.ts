import { describe, expect, it } from 'vitest';
import * as oracle from './index';

const { changes, drag, edges, geometry, graph, handle, resizer, viewport } = oracle;
const groups = { changes, drag, edges, geometry, graph, handle, resizer, viewport };

describe('upstream re-exports', () => {
  it.each(Object.entries(groups))('%s: every export is there', (_name, group) => {
    const missing = Object.entries(group).filter(([, value]) => value === undefined);
    expect(Object.keys(group).length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  it('exposes nothing that needs a DOM', () => {
    const exposed = Object.values(groups).flatMap((group) => Object.keys(group));
    for (const name of [
      'getHandleBounds',
      'updateNodeInternals',
      'isAttributionVisible',
      'getDimensions',
      'getHostForElement',
      'isInputDOMNode',
      'hasSelector',
      'getHandleType',
      'XYDrag',
      'XYHandle',
      'XYMinimap',
      'XYPanZoom',
      'XYResizer',
    ]) {
      expect(exposed).not.toContain(name);
    }
  });

  it('runs the helpers upstream does not export', () => {
    const direction = resizer.getControlDirection('bottom-right');
    const resized = resizer.getDimensionsAfterResize(
      { x: 0, y: 0, width: 100, height: 100, pointerX: 100, pointerY: 100, aspectRatio: 1 },
      direction,
      { x: 150, y: 120, xSnapped: 150, ySnapped: 120 },
      { minWidth: 10, maxWidth: 1000, minHeight: 10, maxHeight: 1000 },
      false,
      [0, 0],
    );
    expect(resized).toEqual({ x: 0, y: 0, width: 150, height: 120 });
    expect(handle.isConnectionValid(true, false)).toBe(false);
    expect(drag.calculateSnapOffset({ dragItems: new Map(), snapGrid: [10, 10], x: 0, y: 0 })).toBeNull();
    expect(viewport.transformToViewport(viewport.viewportToTransform({ x: 1, y: 2, zoom: 3 }))).toEqual({
      x: 1,
      y: 2,
      zoom: 3,
    });
  });

  it('runs the zoom interpolation and constraint of d3', () => {
    expect(viewport.interpolate(0, 10)(0.5)).toBe(5);
    expect(viewport.interpolateZoom([0, 0, 100], [100, 0, 100])(1)[0]).toBeCloseTo(100);
    const constrained = viewport.constrain(
      viewport.zoomIdentity.translate(500, 0),
      [
        [0, 0],
        [100, 100],
      ],
      [
        [0, 0],
        [200, 200],
      ],
    );
    expect(constrained.x).toBe(0);
  });

  it('applies a changeset built from a change list', () => {
    const nodes = [{ id: 'a', position: { x: 0, y: 0 }, data: {} }];
    const next = changes.applyNodeChanges(nodes, new changes.NodeChangeset([changes.selectionChange('a', true)]));
    expect(next[0]).toMatchObject({ selected: true });
  });
});
