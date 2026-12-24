import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Connection, ConnectionMode, Edge, Node } from '@wireloom/kernel';
import {
  EdgesState,
  FlowProvider,
  NodesState,
  WlDragHandle,
  WlEdgeView,
  WlEdgeLayer,
  WlFlow,
  WlHandle,
  WlNodeView,
  WlPane,
  WlSelectionBox,
  WlViewport,
  type BeforeConnect,
} from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting, type WireloomTestingOptions } from '@wireloom/primitives/testing';

/*
 * What the specs of this directory share: an application with markup of its own, tested as an application
 * would. With this name the file is type checked, and is neither run as a spec nor shipped.
 */

@Component({
  selector: 'app-canvas',
  imports: [WlDragHandle, WlEdgeView, WlEdgeLayer, WlHandle, WlNodeView, WlPane, WlSelectionBox, WlViewport],
  template: `
    <div wlPane>
      <div wlViewport>
        <svg wlEdgeLayer>
          @for (id of edges.ids(); track id) {
            <svg:g wlEdgeView [id]="id" #edge="wlEdgeView"><svg:path [attr.d]="edge.path()" /></svg:g>
          }
        </svg>
        @for (id of nodes.ids(); track id) {
          <section wlNodeView [id]="id">
            @if (nodes.node(id)?.type === 'titled') {
              <header wlDragHandle>
                <b>{{ id }}</b>
              </header>
            }
            <i wlHandle type="target" position="left"></i>
            <i wlHandle type="source" position="right" [id]="nodes.node(id)?.type === 'switch' ? 'yes' : null"></i>
            @if (nodes.node(id)?.type === 'switch') {
              <i wlHandle type="source" position="right" id="no"></i>
              <u class="grip"></u>
            }
          </section>
        }
      </div>
      <div wlSelectionBox></div>
    </div>
  `,
})
class Canvas {
  protected readonly nodes = inject(NodesState);
  protected readonly edges = inject(EdgesState);
}

@Component({
  imports: [Canvas, FlowProvider, WlFlow],
  template: `
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div
        wlFlow
        id="plan"
        [beforeConnect]="guard()"
        [connectionMode]="connectionMode()"
        [width]="width()"
        [snapToGrid]="snap()"
        [nodeDragThreshold]="threshold()"
        [selectionOnDrag]="select()"
        [panOnDrag]="pan()"
        [selectionKeyCode]="selectionKey()"
        (connect)="log('connect', $event)"
        (nodeClick)="log('click', $event.node.id)"
        (nodeDoubleClick)="log('double', $event.node.id)"
        (nodeContextMenu)="log('menu', $event.node.id)"
        (nodeMouseEnter)="log('enter', $event.node.id)"
        (nodeMouseLeave)="log('leave', $event.node.id)"
        (nodeDragStop)="log('drag', $event.node.id)"
        (edgeClick)="log('edge', $event.edge.id)"
        (paneClick)="log('pane', $event.type)"
        (moveEnd)="log('moved', $event.viewport)"
      >
        <app-canvas />
      </div>
    </wl-flow-provider>
  `,
})
export class HeadlessPage {
  readonly nodes: Node[] = [
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', position: { x: 300, y: 100 }, data: {}, type: 'titled' },
    { id: 'c', position: { x: 300, y: 300 }, data: {}, type: 'switch', width: 200, height: 90 },
  ];
  readonly edges: Edge[] = [{ id: 'a-c', source: 'a', target: 'c' }];
  readonly guard = signal<BeforeConnect | undefined>(undefined);
  readonly connectionMode = signal<ConnectionMode | undefined>(undefined);
  readonly width = signal<number | undefined>(undefined);
  readonly snap = signal(false);
  readonly threshold = signal(1);
  readonly select = signal(false);
  readonly pan = signal<boolean | readonly number[]>(true);
  readonly selectionKey = signal<string | null>('Shift');
  readonly events: (readonly [string, unknown])[] = [];
  protected log(name: string, detail: Connection | object | string): void {
    this.events.push([name, detail]);
  }
}

export function openHeadlessPage(options?: WireloomTestingOptions) {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(options)] });
  const fixture = TestBed.createComponent(HeadlessPage);
  const flow = FlowHarness.find(fixture);
  const page = fixture.componentInstance;
  return { fixture, flow, page, names: () => page.events.map(([name]) => name) };
}

/** A drag, written once: it runs under jsdom and in a browser as it is. */
export function describeDragging(): void {
  describe('a drag written with the driver', () => {
    it('moves the node, selects it and tells the application', async () => {
      const { flow, page } = openHeadlessPage();
      const { driver } = flow;
      driver.down({ x: 75, y: 20 }, { on: flow.node('a').element });
      driver.move({ x: 77, y: 20 });
      driver.move({ x: 127, y: 50 });
      driver.up();
      await flow.settle();
      expect(flow.node('a').position()).toEqual({ x: 50, y: 30 });
      expect(flow.node('a').element.style.transform).toBe('translate(50px, 30px)');
      expect(flow.edge('a-c').endpoints()).toMatchObject({ sourceX: 203, sourceY: 50, targetX: 297, targetY: 345 });
      expect(flow.node('a').isSelected()).toBe(true);
      expect(page.events).toEqual([['drag', 'a']]);
    });

    it('is one call with the harness, at any zoom', async () => {
      const { flow } = openHeadlessPage();
      await flow.zoom(2);
      await flow.node('a').drag({ x: 40, y: -10 });
      expect(flow.node('a').position()).toEqual({ x: 40, y: -10 });
    });
  });
}
