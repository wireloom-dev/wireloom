// Dragging in a page: the parts of a node the registry finds, and the views that run.
import { Component, inject, signal, viewChild } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { ElementRegistry, InputPipeline, InteractionState, NodesState } from '../contracts';
import { provideWireloom, withDragModifiers } from '../config';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlNoDrag } from '../input';
import { ManualClock } from '../clock';
import { WlNode, injectNodeContext } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { FlowProvider } from '../scope/flow-provider';
import {
  RenderCounter,
  SampleDriver,
  chainEdges,
  gridNodes,
  render,
  renderOnServer,
  targetOf,
  testNode,
} from '../testing-internal';
import { ENTITY_ORIGIN } from '../tokens';
import { WlDragHandle } from './index';

@Component({
  selector: 'app-page',
  imports: [ShownNodes, WlDragHandle, WlFlow, WlNoDrag, WlNode],
  template: `
    <div wlFlow [(appNodes)]="nodes" (nodeDragStop)="stopped.push($event.node.id)">
      <section wlNode id="a">
        @if (handle()) {
          <header wlDragHandle><b>grip</b><button wlNoDrag>menu</button></header>
        }
        <p><input /></p>
      </section>
      <section wlNode id="b"><i class="grip"></i><u></u></section>
    </div>
    <em wlDragHandle>outside of a flow</em>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0), testNode('b', 200, 0, { dragHandle: '.grip' })]);
  readonly handle = signal(true);
  readonly stopped: string[] = [];
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
  readonly elements = viewChild.required(WlFlow, { read: ElementRegistry });
}

async function show() {
  const page = await render(Page);
  const { component, element } = page;
  const driver = new SampleDriver(component.pipeline(), new ManualClock());
  /** Drags what is there from an element. Returns the nodes that were dragged. */
  const drag = (selector: string): string[] => {
    const path: Element[] = [];
    for (let at: Element | null = element(selector); at; at = at.parentElement) path.push(at);
    const target = component.elements().resolve(path, element('[wlFlow]'));
    driver.drag({ x: 300, y: 300 }, { x: 340, y: 300 }, target);
    return component.stopped.splice(0);
  };
  return { ...page, drag };
}

describe('the part a node is dragged by', () => {
  it('is wlDragHandle, except where a boundary is inside it', async () => {
    const { drag, component, fixture, element } = await show();
    expect(element('header').className).toBe('wl-drag-handle');
    expect([drag('header'), drag('b'), drag('button'), drag('p'), drag('[id=a]')]).toEqual([['a'], ['a'], [], [], []]);
    // Without its handle, the whole node is one.
    component.handle.set(false);
    await fixture.whenStable();
    expect(drag('p')).toEqual(['a']);
    // As upstream, an input drags its node unless it is in a boundary.
    expect(drag('input')).toEqual(['a']);
  });

  it('is what the selector dragHandle of the node finds', async () => {
    const { drag } = await show();
    expect([drag('i'), drag('u')]).toEqual([['b'], []]);
  });

  it('is in the HTML of the server', async () => {
    expect(await renderOnServer(Page)).toMatch(/<header[^>]* class="wl-drag-handle"/);
  });
});

@Component({
  selector: 'app-locked',
  imports: [ShownNodes, WlFlow, WlNode],
  template: `<div wlFlow [(appNodes)]="nodes"><section wlNode id="a"></section></div>`,
  providers: [
    provideWireloom(
      withDragModifiers((positions) => new Map(Array.from(positions, ([id, { x }]) => [id, { x, y: 0 }]))),
    ),
  ],
})
class LockedPage {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0)]);
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
}

@Component({
  imports: [Page, LockedPage],
  template: '<app-page /><app-locked />',
})
class TwoPages {
  readonly free = viewChild.required(Page);
  readonly locked = viewChild.required(LockedPage);
}

describe('a modifier of a component', () => {
  it('is for the flows in it only', async () => {
    const { component } = await render(TwoPages);
    const places = [component.free(), component.locked()].map((page) => {
      const driver = new SampleDriver(page.pipeline(), new ManualClock());
      driver.down({ x: 300, y: 300 }, targetOf({ kind: 'node', id: 'a' }, { inDragHandle: true }));
      driver.move({ x: 310, y: 300 });
      driver.move({ x: 340, y: 350 });
      driver.up();
      return page.nodes()[0]?.position;
    });
    expect(places).toEqual([
      { x: 30, y: 50 },
      { x: 30, y: 0 },
    ]);
  });
});

describe('a page that goes away', () => {
  it('ends the drag, and the application has its nodes where they were', async () => {
    const { component, fixture } = await render(Page);
    const before = component.nodes();
    const clock = new ManualClock();
    const driver = new SampleDriver(component.pipeline(), clock);
    driver.down({ x: 300, y: 300 }, targetOf({ kind: 'node', id: 'a' }, { inDragHandle: true }));
    driver.move({ x: 310, y: 300 });
    driver.move({ x: 340, y: 300 });
    fixture.destroy();
    expect(component.nodes()).toEqual(before);
    expect(component.stopped).toEqual([]);
  });
});

const renders = new RenderCounter();

@Component({ selector: 'app-card', template: `{{ count() }}{{ node.positionAbsoluteX() }}{{ node.dragging() }}` })
class Card {
  protected readonly node = injectNodeContext();
  protected readonly count = () => renders.count(this.node.id());
}

@Component({
  selector: 'g[appLine]',
  hostDirectives: [{ directive: WlEdge, inputs: ['id'] }],
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
  template: `<svg:path [attr.d]="edge.path()" />
    {{ count() }}`,
})
class Line {
  protected readonly edge = inject(WlEdge);
  protected readonly count = () => renders.count(this.edge.id());
}

@Component({
  imports: [Card, FlowProvider, Line, WlEdgeLayer, WlFlow, WlNode],
  template: `
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow [selectNodesOnDrag]="false" [autoPanOnNodeDrag]="false">
        <svg wlEdgeLayer>
          @for (edge of edges; track edge.id) {
            <g appLine [id]="edge.id"></g>
          }
        </svg>
        @for (node of nodes; track node.id) {
          <div wlNode [id]="node.id"><app-card /></div>
        }
      </div>
    </wl-flow-provider>
  `,
  providers: [{ provide: ENTITY_ORIGIN, useValue: 'array' }],
})
class LargePage {
  readonly nodes = gridNodes(10_000);
  readonly edges: Edge[] = chainEdges(this.nodes);
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
  readonly state = viewChild.required(WlFlow, { read: NodesState });
  readonly interaction = viewChild.required(WlFlow, { read: InteractionState });
}

describe('the views that run', () => {
  it('are the ones of the dragged node and its edges, among ten thousand', async () => {
    const { fixture, component } = await render(LargePage);
    const driver = new SampleDriver(component.pipeline(), new ManualClock());
    const target = targetOf({ kind: 'node', id: 'n55' });
    // Nothing is measured here, and a drag needs the size.
    component.state().setMeasurements([{ id: 'n55', dimensions: { width: 100, height: 40 } }]);
    await fixture.whenStable();
    expect(Object.keys(renders.take())).toHaveLength(19_999);
    driver.down({ x: 300, y: 300 }, target);
    driver.move({ x: 310, y: 300 });
    driver.move({ x: 320, y: 300 });
    await fixture.whenStable();
    expect(component.interaction().dragging()).toBe(true);
    expect(renders.take()).toEqual({ n55: 1, e54: 1, e55: 1 });
    driver.move({ x: 330, y: 300 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ n55: 1, e54: 1, e55: 1 });
    driver.up();
    await fixture.whenStable();
    // Only the flag changes.
    expect(renders.take()).toEqual({ n55: 1 });
    expect(component.state().node('n55')?.position.x).toBe(5 * 150 + 20);
  }, 60_000);
});
