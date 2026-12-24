import { Component, computed, inject, signal } from '@angular/core';
import type { Edge, HandleType, Node, XYPosition } from '@wireloom/kernel';
import { ElementRegistry, InputPipeline, injectEdgeContext, type ReconnectEvent } from '@wireloom/primitives';
import {
  SampleDriver,
  render,
  renderOnServer,
  targetOf,
  testNode,
} from '../../../../primitives/src/lib/testing-internal';
import { BaseEdge } from '../edges';
import { Wireloom } from '../flow';
import { EdgeReconnectAnchor } from './index';

const position = signal<XYPosition | undefined>(undefined);
const size = signal<number | undefined>(undefined);
const type = signal<HandleType>('target');
let runtime: { readonly registry: ElementRegistry; readonly input: InputPipeline };

/** A custom edge with a grip at its target, as an application writes it. */
@Component({
  selector: 'g[appGripEdge]',
  imports: [BaseEdge, EdgeReconnectAnchor],
  template: `
    @if (!moving()) {
      <svg:g wlBaseEdge [path]="path()" />
    }
    <wl-edge-reconnect-anchor
      [type]="type()"
      dragThreshold="4"
      [position]="position()"
      [size]="size() ?? 25"
      [(reconnecting)]="moving"
      ><b>grip</b></wl-edge-reconnect-anchor
    >
  `,
})
class GripEdge {
  private readonly edge = injectEdgeContext();
  protected readonly moving = signal(false);
  protected readonly position = position;
  protected readonly size = size;
  protected readonly type = type;
  protected readonly path = computed(() => `M${String(this.edge.sourceX())},0 L${String(this.edge.targetX())},0`);
}

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    runtime = { registry: inject(ElementRegistry), input: inject(InputPipeline) };
  }
}

@Component({
  selector: 'app-page',
  imports: [Probe, Wireloom],
  template: `
    <wire-loom [nodes]="nodes" [(edges)]="edges" [edgeTypes]="types" (reconnect)="moved.push($event)">
      <app-probe />
    </wire-loom>
  `,
})
class Page {
  readonly nodes: Node[] = [testNode('a', 0, 0), testNode('b', 200, 100), testNode('c', 0, 300)];
  readonly edges = signal<Edge[]>([{ id: 'e', type: 'grip', source: 'a', target: 'b', zIndex: 7 }]);
  readonly types = { grip: GripEdge };
  readonly moved: ReconnectEvent[] = [];
}

afterEach(() => {
  position.set(undefined);
  size.set(undefined);
  type.set('target');
});

describe('<wl-edge-reconnect-anchor>', () => {
  it('is a grip at the end of the edge, or where the application puts it', async () => {
    const { element, fixture, host } = await render(Page);
    const anchor = element('.angular-flow__edgeupdater');
    expect(anchor.className).toContain('angular-flow__edgeupdater-target');
    expect(anchor.textContent.trim()).toBe('grip');
    expect(anchor.style).toMatchObject({ width: '25px', height: '25px', zIndex: '7' });
    // The target handle of a node is at the middle of its upper side.
    expect(anchor.style.transform).toBe('translate(-50%, -50%) translate(250px, 100px)');
    expect(runtime.registry.resolve([anchor], host).part).toMatchObject({
      kind: 'reconnect-anchor',
      edgeId: 'e',
      type: 'target',
      dragThreshold: 4,
    });
    type.set('source');
    await fixture.whenStable();
    expect(anchor.style.transform).toBe('translate(-50%, -50%) translate(50px, 40px)');
    expect(anchor.className).toContain('angular-flow__edgeupdater-source');
    position.set({ x: 5, y: 6 });
    size.set(30);
    await fixture.whenStable();
    expect(anchor.style.transform).toBe('translate(-50%, -50%) translate(5px, 6px)');
    expect(anchor.style.width).toBe('30px');
  });

  it('reconnects its edge, and tells while it does', async () => {
    const { component, element, fixture, host } = await render(Page);
    const driver = new SampleDriver(runtime.input, { now: () => 0 });
    driver.down({ x: 250, y: 100 }, targetOf({ kind: 'reconnect-anchor', edgeId: 'e', type: 'target' }));
    driver.move({ x: 100, y: 250 }, targetOf({ kind: 'pane' }));
    await fixture.whenStable();
    expect(host.querySelector('.angular-flow__edge-path')).toBeNull();
    expect(element('.angular-flow__edgeupdater').textContent.trim()).toBe('');
    driver.move({ x: 50, y: 300 }, targetOf({ kind: 'handle', nodeId: 'c', handleId: null, type: 'target' }));
    driver.up();
    await fixture.whenStable();
    expect(component.edges()).toMatchObject([{ id: 'xy-edge__a-c', target: 'c' }]);
    expect(component.moved).toMatchObject([{ oldEdge: { id: 'e' }, newConnection: { source: 'a', target: 'c' } }]);
    expect(element('.angular-flow__edgeupdater').textContent.trim()).toBe('grip');
    expect(host.querySelector('.angular-flow__edge-path')).not.toBeNull();
  });

  it('is in the server HTML', async () => {
    expect(await renderOnServer(Page)).toContain('angular-flow__edgeupdater-target');
  });
});
