import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  InjectionToken,
  ViewEncapsulation,
  computed,
  inject,
} from '@angular/core';
import {
  EDGE_LAYER,
  EdgeLayer,
  ElementRegistry,
  FlowProvider,
  LinearIndex,
  Wireloom,
  getPointAtFraction,
  gesturePriorities,
  injectEdgeContext,
  injectFlowRuntime,
  provideWireloom,
  withEdgePaths,
  withSpatialIndex,
  type Edge,
  type EdgePathFn,
  type EdgeRenderer,
  type EdgeScene,
  type FlowGesture,
  type GestureClaim,
  type PointerSample,
} from '@wireloom/core';
import { Page, bound, open } from './flow.test-d';

@Component({ imports: [Wireloom], template: `<wire-loom ${bound} />` })
class Plain extends Page {}

/** A line through the points of an edge. The hit test and the edge layers read the same function. */
const throughPoints: EdgePathFn = ({ sourceX, sourceY, targetX, targetY, points = [] }) => {
  const line = [{ x: sourceX, y: sourceY }, ...points, { x: targetX, y: targetY }];
  return [`M${line.map(({ x, y }) => `${String(x)},${String(y)}`).join('L')}`, 0, 0, 0, 0];
};

describe('WP-404, layout', () => {
  it('reads sizes and edges as plain data, and writes the places as one step', async () => {
    const { flow, page, steps } = await open(Plain);
    const { nodes, edges, transactions } = flow.runtime;
    const input = structuredClone({
      nodes: nodes.list().map(({ id, parentId }) => ({ id, parentId, size: nodes.measured(id) })),
      edges: edges.list().map(({ id, source, target }) => ({ id, source, target })),
    });
    expect(input.nodes[0]?.size).toEqual({ width: 150, height: 40 });
    transactions.commit(
      {
        nodeChanges: input.nodes.map(({ id }, index) => ({
          id,
          type: 'position',
          position: { x: 0, y: index * 100 },
        })),
      },
      { label: 'layout' },
    );
    await flow.settle();
    expect(page.nodes().map(({ position }) => position.y)).toEqual([0, 100, 200]);
    expect(steps).toHaveLength(1);
  });
});

describe('WP-405, routing', () => {
  /** Leads the edge below the node `o` while that is in its way: an interceptor computes, the path function draws. */
  @Directive({
    selector: 'wire-loom[appRouter], wl-flow-provider[appRouter]',
    providers: [provideWireloom(withEdgePaths({ routed: throughPoints }))],
  })
  class Router {
    constructor() {
      const { edges, transactions } = injectFlowRuntime();
      const end = transactions.intercept((changes, next) => {
        const moved = changes.nodeChanges.find((change) => change.type === 'position' && change.id === 'o');
        const edge = edges.edge('ab');
        if (moved?.type !== 'position' || !moved.position || !edge) {
          next(changes);
          return;
        }
        const points = moved.position.y < 100 ? [75, 675].map((x) => ({ x, y: 243 })) : [];
        next({
          ...changes,
          edgeChanges: [...changes.edgeChanges, { id: 'ab', type: 'update', item: { pathOptions: { points } } }],
        });
      });
      inject(DestroyRef).onDestroy(end);
    }
  }
  @Component({ imports: [Router, Wireloom], template: `<wire-loom appRouter ${bound} />` })
  class Routed extends Page {}
  @Component({
    imports: [FlowProvider, Router, Wireloom],
    template: `<wl-flow-provider appRouter><wire-loom ${bound} /></wl-flow-provider>`,
  })
  class RoutedInProvider extends Page {}

  it.each([Routed, RoutedInProvider])('writes the points of an edge in the step that moves a node', async (type) => {
    const { flow, root, steps } = await open(type, [], ({ edges }) => {
      edges.update((all) => all.map((edge) => ({ ...edge, type: 'routed' })));
    });
    const { spatial } = flow.runtime;
    await flow.node('o').dragTo({ x: 300, y: 600 });
    expect(spatial.edgesAt({ x: 375, y: 20 }, 5)).toEqual(['ab']);
    steps.length = 0;
    await flow.node('o').dragTo({ x: 300, y: 0 });
    expect(root.querySelector('.angular-flow__edge-path')?.getAttribute('d')).toContain('L675,243');
    expect(spatial.edgesAt({ x: 375, y: 243 }, 2)).toEqual(['ab']);
    expect(spatial.edgesAt({ x: 375, y: 20 }, 5)).toEqual([]);
    expect(steps).toHaveLength(1);
    flow.runtime.transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(spatial.edgesAt({ x: 375, y: 20 }, 5)).toEqual(['ab']);
  });
});

describe('WP-415, editable edges', () => {
  class MovePoint implements FlowGesture {
    readonly name = 'waypoint';
    readonly priority = gesturePriorities['node-drag'] + 1;
    private readonly runtime = injectFlowRuntime();
    recognize({ target }: PointerSample): GestureClaim | null {
      const { part } = target;
      if (part.kind !== 'custom' || part.name !== 'waypoint' || part.id === undefined) return null;
      const { id } = part;
      return {
        threshold: { distance: 1 },
        start: () => {
          const live = this.runtime.transactions.begin({ gesture: this.name });
          return {
            move: ({ flow }) => {
              live.update({ edgeChanges: [{ id, type: 'update', item: { pathOptions: { points: [flow] } } }] });
            },
            end: () => {
              live.commit();
            },
            cancel: () => {
              live.rollback();
            },
          };
        },
      };
    }
  }
  const GESTURE = new InjectionToken<FlowGesture>('waypoint gesture');
  @Directive({
    selector: '[appEditable]',
    providers: [
      { provide: GESTURE, useFactory: () => new MovePoint() },
      provideWireloom(withEdgePaths({ points: throughPoints })),
    ],
  })
  class Editable {
    constructor() {
      inject(DestroyRef).onDestroy(injectFlowRuntime().input.addGesture(inject(GESTURE)));
    }
  }
  @Component({
    selector: 'g[appPointEdge]',
    template: `<svg:circle class="dot" r="4" [attr.cx]="point()?.x" [attr.cy]="point()?.y" />`,
    encapsulation: ViewEncapsulation.None,
  })
  class PointEdge {
    private readonly edge = injectEdgeContext();
    readonly point = computed(() => injectedPoints(this.edge.pathOptions())?.[0]);
    constructor() {
      const { nativeElement } = inject<ElementRef<Element>>(ElementRef);
      const part = () => ({ kind: 'custom' as const, name: 'waypoint', id: this.edge.id() });
      inject(DestroyRef).onDestroy(inject(ElementRegistry).register(nativeElement, part));
    }
  }
  const injectedPoints = (options: Edge['pathOptions']) => options?.points;
  @Component({
    imports: [Editable, Wireloom],
    template: `<wire-loom appEditable [edgeTypes]="types" ${bound} />`,
  })
  class Editor extends Page {
    readonly types = { points: PointEdge };
  }

  it('drags a point of an edge in one step, and the edge is hit where it is drawn', async () => {
    const { flow, page, root, steps } = await open(Editor, [], ({ edges }) => {
      edges.update((all) =>
        all.map((edge) => ({ ...edge, type: 'points', pathOptions: { points: [{ x: 300, y: 300 }] } })),
      );
    });
    const dot = root.querySelector('.dot');
    if (!dot) throw new Error('No waypoint.');
    flow.driver.drag({ x: 300, y: 300 }, { x: 350, y: 340 }, { on: dot });
    await flow.settle();
    expect(page.edges()[0]?.pathOptions?.points).toEqual([{ x: 350, y: 340 }]);
    expect(steps).toHaveLength(1);
    expect(flow.runtime.spatial.edgesAt({ x: 350, y: 340 }, 2)).toEqual(['ab']);
  });
});

describe('WP-417, animation', () => {
  it('moves nodes on the clock as one step, and an object along the path of an edge', async () => {
    const { flow, page, steps } = await open(Plain);
    const { clock, transactions } = flow.runtime;
    const live = transactions.begin({ origin: 'api', label: 'animate' });
    const from = clock.now();
    const step = (now: number) => {
      const done = Math.min((now - from) / 200, 1);
      live.update({ nodeChanges: [{ id: 'a', type: 'position', position: { x: 100 * done, y: 0 } }] });
      if (done < 1) clock.frame(step);
      else live.commit();
    };
    clock.frame(step);
    await flow.advance(100);
    const middle = flow.node('a').position().x;
    expect(middle).toBeGreaterThan(20);
    expect(middle).toBeLessThan(80);
    await flow.advance(200);
    expect(page.nodes()[0]?.position.x).toBe(100);
    expect(steps).toHaveLength(1);
    expect(getPointAtFraction('M0,0 L10,0', 0.5).point).toEqual({ x: 5, y: 0 });
  });
});

describe('WP-420, spatial indexes', () => {
  it('answer the queries of the flow they are given to', async () => {
    const { flow } = await open(Plain, [provideWireloom(withSpatialIndex(() => new LinearIndex()))]);
    expect(flow.runtime.spatial.nodeIndex).toBeInstanceOf(LinearIndex);
    expect(flow.runtime.spatial.nodesAt({ x: 310, y: 10 })).toEqual(['o']);
  });
});

describe('WP-421 and WP-422, edge layers', () => {
  const made: Layer[] = [];
  class Layer extends EdgeLayer {
    scene: EdgeScene | undefined;
    constructor() {
      super();
      made.push(this);
    }
    draws(edge: Edge): boolean {
      return edge.id !== 'svg';
    }
    create(): EdgeRenderer {
      return {
        setScene: (scene) => {
          this.scene = scene;
        },
        update: () => undefined,
        draw: () => undefined,
        destroy: () => undefined,
      };
    }
  }
  @Directive({
    selector: 'wire-loom[appCanvas], wl-flow-provider[appCanvas]',
    providers: [{ provide: EDGE_LAYER, useFactory: () => new Layer() }],
  })
  class Canvas {}
  @Component({ imports: [Canvas, Wireloom], template: `<wire-loom appCanvas ${bound} />` })
  class OnFlow extends Page {}
  @Component({
    imports: [Canvas, FlowProvider, Wireloom],
    template: `<wl-flow-provider appCanvas><wire-loom ${bound} /></wl-flow-provider>`,
  })
  class OnProvider extends Page {}

  it.each([OnFlow, OnProvider])('draw the edges they take, and leave the others to SVG', async (type) => {
    made.length = 0;
    const { flow, root } = await open(type, [], ({ edges }) => {
      edges.update((all) => [...all, { id: 'svg', source: 'a', target: 'o' }]);
    });
    await flow.settle();
    expect(made).toHaveLength(1);
    expect(made[0]?.scene?.first).toHaveLength(2);
    expect(root.querySelector('canvas')).not.toBeNull();
    expect(root.querySelectorAll('.angular-flow__edge-path')).toHaveLength(1);
  });
});
