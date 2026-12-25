import { Component, ElementRef, inject, signal } from '@angular/core';
import * as primitives from '../../public-api';
import {
  FlowProvider,
  WlConnectionLine,
  WlDragHandle,
  WlEdge,
  WlEdgeLayer,
  WlEdgeView,
  WlFlow,
  WlHandle,
  WlNoDrag,
  WlNoKey,
  WlNoPan,
  WlNoWheel,
  WlNode,
  WlNodeView,
  WlNodesSelection,
  WlPane,
  WlPortal,
  WlPortalOutlet,
  WlReconnectAnchor,
  WlResizeControl,
  WlSelectionBox,
  WlViewport,
} from '../../public-api';
import { EdgeCanvas } from '../edge/edge-canvas';
import { renderOnServer, watchParts } from '../testing-internal';

// Angular puts the canvas of an edge layer on the page by itself, so no template leads to it.
const notRendered = watchParts(primitives, { EdgeCanvas });

const node = {
  data: {},
  position: { x: 0, y: 0 },
  width: 100,
  height: 40,
  handles: [
    { type: 'target', position: 'left', x: -5, y: 15, width: 10, height: 10 },
    { type: 'source', position: 'right', x: 95, y: 15, width: 10, height: 10 },
  ] satisfies primitives.NodeHandle[],
};

/** The views of a node and of an edge that come from arrays and not from directives. */
@Component({
  selector: 'app-views',
  imports: [WlEdgeView, WlNodeView],
  template: `
    <div wlNodeView id="c">c</div>
    <svg><svg:g wlEdgeView id="c-d" #view="wlEdgeView"><svg:path [attr.d]="view.path()" /></svg:g></svg>
  `,
})
class Views {}

@Component({
  selector: 'app-page',
  imports: [
    EdgeCanvas,
    FlowProvider,
    Views,
    WlConnectionLine,
    WlDragHandle,
    WlEdge,
    WlEdgeLayer,
    WlFlow,
    WlHandle,
    WlNoDrag,
    WlNoKey,
    WlNoPan,
    WlNoWheel,
    WlNode,
    WlNodesSelection,
    WlPane,
    WlPortal,
    WlPortalOutlet,
    WlReconnectAnchor,
    WlResizeControl,
    WlSelectionBox,
    WlViewport,
  ],
  template: `
    <wl-flow-provider>
      <div wlFlow width="800" height="600" fitView>
        <div wlPane></div>
        <div wlViewport>
          <canvas wlEdgeCanvas></canvas>
          <svg wlEdgeLayer>
            <svg:g wlEdge id="a-b" source="a" target="b" #edge="wlEdge">
              <svg:path [attr.d]="edge.path()" />
              <svg:circle wlReconnectAnchor type="target" />
            </svg:g>
            <svg:g wlConnectionLine #line="wlConnectionLine"><svg:path [attr.d]="line.path()" /></svg:g>
          </svg>
          <div
            wlNode
            id="a"
            [(position)]="a"
            width="100"
            height="40"
            [selected]="true"
            [handles]="[{ type: 'source', position: 'right', x: 95, y: 15, width: 10, height: 10 }]"
          >
            <b wlDragHandle>a</b>
            <i wlHandle type="source" position="right"></i>
            <i wlResizeControl position="bottom-right"></i>
            <input wlNoDrag wlNoPan wlNoWheel wlNoKey />
          </div>
          <div
            wlNode
            id="b"
            [(position)]="b"
            width="100"
            height="40"
            [handles]="[{ type: 'target', position: 'left', x: -5, y: 15, width: 10, height: 10 }]"
          >
            <i wlHandle type="target" position="left"></i>
          </div>
          <div wlNodesSelection></div>
        </div>
        <div wlSelectionBox></div>
        <div wlPortalOutlet="root"></div>
        <b *wlPortal="'root'">portal</b>
      </div>
    </wl-flow-provider>
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow width="800" height="600"><app-views /></div>
    </wl-flow-provider>
  `,
})
class Page {
  protected readonly a = signal({ x: 0, y: 0 });
  protected readonly b = signal({ x: 300, y: 100 });
  protected readonly nodes = [
    { ...node, id: 'c' },
    { ...node, id: 'd', position: { x: 300, y: 0 } },
  ];
  protected readonly edges = [{ id: 'c-d', source: 'c', target: 'd' }];
}

@Component({ selector: 'app-hasty', template: '' })
class Hasty {
  constructor() {
    inject(primitives.FlowClock).frame(() => undefined);
    inject(primitives.InputPipeline).attach(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
  }
}

@Component({ selector: 'app-guilty', imports: [Hasty, WlFlow], template: '<div wlFlow><app-hasty /></div>' })
class Guilty {}

describe('a page with every directive and component of the primitives', () => {
  it('renders on the server, and leaves the browser, the clock and the input alone', async () => {
    const html = await renderOnServer(Page);
    // Both kinds of edge have their line, so both kinds of node are known.
    expect(html.match(/ d="M[^"]+"/g)).toHaveLength(2);
    expect(html).toContain('<b>portal</b>');
  });

  it('leaves none out', () => {
    expect(notRendered()).toEqual([]);
  });

  it('would fail for one that schedules something or attaches the input', async () => {
    await expect(renderOnServer(Guilty)).rejects.toThrow('clock.frame(), input.attach()');
  });
});
