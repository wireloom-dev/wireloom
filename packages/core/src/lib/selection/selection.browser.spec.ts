// Selecting in <wire-loom>, in a real browser and with the stylesheet of the kit: the classes, what lies over
// what, and what is not the pane.
import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { SelectionState, ViewportState, WlFlow } from '@wireloom/primitives';
import { cdp } from 'vitest/browser';
import { EdgeToolbar } from '@wireloom/core/edge-toolbar';
import { NodeToolbar } from '@wireloom/core/node-toolbar';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { Panel } from '../panel';
import { ViewportPortal } from '../portals';

@Component({
  selector: 'app-root',
  imports: [EdgeToolbar, NodeToolbar, Panel, ViewportPortal, Wireloom],
  template: `
    <!-- The frame of a test is 414 pixels wide. -->
    <div style="width: 380px; height: 400px">
      <wire-loom
        [(nodes)]="nodes"
        [(edges)]="edges"
        [selectionOnDrag]="selectionOnDrag()"
        [panOnDrag]="panOnDrag()"
        [nodeOrigin]="[0, 0]"
        (paneClick)="told.push('pane')"
        (paneContextMenu)="told.push('menu')"
        (selectionChange)="told.push('change')"
      >
        <wl-panel position="top-left"><div id="panel">panel</div></wl-panel>
        <wl-node-toolbar nodeId="a" [isVisible]="true"><div id="node-toolbar">node</div></wl-node-toolbar>
        <wl-edge-toolbar edgeId="ab" [x]="190" [y]="200" [isVisible]="true" selectEdgeOnClick>
          <div id="edge-toolbar">edge</div>
        </wl-edge-toolbar>
        <wl-viewport-portal><div id="portal">portal</div></wl-viewport-portal>
        <div id="content">content</div>
      </wire-loom>
    </div>
  `,
  styles: `
    #panel,
    #node-toolbar,
    #edge-toolbar,
    #portal,
    #content {
      width: 60px;
      height: 20px;
    }
    #portal {
      position: absolute;
      top: 300px;
      left: 100px;
      pointer-events: all;
    }
    #content {
      position: absolute;
      top: 350px;
      left: 250px;
      z-index: 9;
    }
  `,
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 50, y: 100 }, data: { label: 'a' } },
    { id: 'b', position: { x: 190, y: 250 }, data: { label: 'b' } },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly selectionOnDrag = signal(true);
  readonly panOnDrag = signal<boolean | number[]>([1, 2]);
  readonly told: string[] = [];
  readonly selection = viewChild.required(WlFlow, { read: SelectionState });
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
}

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}
const protocol = (): Protocol => cdp() as unknown as Protocol;

/** The protocol counts from the corner of the outermost page, a test runs in a scaled frame of it. */
function toPage(x: number, y: number): { x: number; y: number } {
  const frame = window.frameElement as HTMLElement | null;
  if (!frame) return { x, y };
  const rect = frame.getBoundingClientRect();
  const scale = rect.width / frame.offsetWidth;
  return { x: rect.left + (frame.clientLeft + x) * scale, y: rect.top + (frame.clientTop + y) * scale };
}
type Point = readonly [x: number, y: number];
const left = { button: 'left', buttons: 1, clickCount: 1 };
const middle = { button: 'middle', buttons: 4, clickCount: 1 };

async function show() {
  const page = await render(Page);
  const { component, fixture, element, host } = page;
  await vi.waitFor(() => {
    expect(component.viewport().initialized()).toBe(true);
    expect(getComputedStyle(element('.angular-flow__node')).visibility).toBe('visible');
  });
  const flow = element('wire-loom').getBoundingClientRect();
  const mouse = (type: string, [x, y]: Point, more: object = {}) =>
    protocol().send('Input.dispatchMouseEvent', {
      type,
      ...toPage(flow.left + x, flow.top + y),
      button: 'none',
      ...more,
    });
  const drag = async (button: object, from: Point, ...points: readonly Point[]): Promise<void> => {
    await mouse('mouseMoved', from);
    await mouse('mousePressed', from, button);
    for (const point of points) await mouse('mouseMoved', point, button);
    await mouse('mouseReleased', points.at(-1) ?? from, button);
    await fixture.whenStable();
  };
  /** Resolves when the page has heard the wheel, so that "nothing moved" is not only "nothing yet". */
  const wheel = async (at: Point): Promise<void> => {
    const heard = new Promise((resolve) => {
      window.addEventListener('wheel', resolve, { once: true });
    });
    await mouse('mouseWheel', at, { deltaX: 0, deltaY: -100 });
    await heard;
    await fixture.whenStable();
  };
  const middleOf = (selector: string): Point => {
    const { x, y, width, height } = element(selector).getBoundingClientRect();
    return [x - flow.x + width / 2, y - flow.y + height / 2];
  };
  component.told.length = 0;
  return {
    ...page,
    mouse,
    drag,
    wheel,
    middleOf,
    told: () => component.told.splice(0),
    shown: (name: string) => host.querySelector(`.angular-flow__${name}`),
    ids: () => [component.selection().nodeIds(), component.selection().edgeIds()],
  };
}

const start = { x: 0, y: 0, zoom: 1 };

afterEach(async () => {
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe('selecting in <wire-loom>', () => {
  it('has the classes of upstream', async () => {
    const { component, fixture, element, mouse, shown } = await show();
    const pane = element('.angular-flow__pane');
    const names = () => ['draggable', 'dragging', 'selection'].filter((name) => pane.classList.contains(name));
    expect(names()).toEqual(['selection']);
    component.selectionOnDrag.set(false);
    component.panOnDrag.set(true);
    await fixture.whenStable();
    expect(names()).toEqual(['draggable']);
    component.selectionOnDrag.set(true);
    component.panOnDrag.set(false);
    await mouse('mouseMoved', [30, 60]);
    await mouse('mousePressed', [30, 60], left);
    for (const to of [40, 300]) await mouse('mouseMoved', [to, 320], left);
    await vi.waitFor(() => {
      expect(shown('selection')?.className).toContain('angular-flow__container');
    });
    // Over the nodes, and transparent for the pointer's sake.
    expect(getComputedStyle(element('.angular-flow__selection')).zIndex).toBe('6');
    expect(shown('nodesselection')).toBeNull();
    await mouse('mouseReleased', [330, 320], left);
    await vi.waitFor(() => {
      expect(shown('nodesselection')?.className).toContain('nopan');
    });
    expect(shown('selection')).toBeNull();
    expect(document.activeElement).toBe(element('.angular-flow__nodesselection-rect'));
  });

  it('pans from the box around the nodes with the middle mouse button', async () => {
    const { component, drag, middleOf, element } = await show();
    await drag(left, [45, 60], [50, 60], [335, 330]);
    const box = '.angular-flow__nodesselection-rect';
    await drag(middle, middleOf(box), [200, 210], [230, 250]);
    const { x, y } = component.viewport().viewport();
    expect([x > 0, y > 0]).toEqual([true, true]);
    const flow = element('wire-loom').getBoundingClientRect();
    const rect = element(box).getBoundingClientRect();
    expect(rect.x - flow.x).toBeCloseTo(50 + x, 0);
    expect(rect.y - flow.y).toBeCloseTo(100 + y, 0);
  });

  it.each(['#panel', '#node-toolbar', '#edge-toolbar', '#portal', '#content'])(
    'does not take a click on %s for one on the pane',
    async (selector) => {
      const { component, drag, middleOf, told, ids } = await show();
      component.selection().select({ nodes: ['b'] });
      await new Promise(requestAnimationFrame);
      told();
      await drag(left, middleOf(selector));
      if (selector === '#edge-toolbar') expect(ids()).toEqual([[], ['ab']]);
      else expect([ids(), told()]).toEqual([[['b'], []], []]);
    },
  );

  it('pans from the edge toolbar, and neither pans nor zooms from the node toolbar and a panel', async () => {
    const { component, fixture, drag, middleOf, wheel } = await show();
    component.selectionOnDrag.set(false);
    component.panOnDrag.set(true);
    await fixture.whenStable();
    const viewport = () => component.viewport().viewport();
    for (const selector of ['#node-toolbar', '#panel']) {
      const from = middleOf(selector);
      await drag(left, from, [from[0] + 10, from[1]], [from[0] + 40, from[1]]);
      await wheel(from);
      await drag({ ...left, clickCount: 2 }, from);
      expect(viewport()).toEqual(start);
    }
    const from = middleOf('#edge-toolbar');
    await drag(left, from, [from[0] + 10, from[1]], [from[0] + 40, from[1]]);
    expect(viewport().x).toBeGreaterThan(0);
  });

  it('selects a node and an edge with a click, and nothing with one on the pane', async () => {
    const { component, drag, middleOf, ids, element } = await show();
    await drag(left, middleOf('.angular-flow__node'));
    expect(ids()).toEqual([['a'], []]);
    expect(element('.angular-flow__node').classList.contains('selected')).toBe(true);
    // On the line, between the first node and the toolbar.
    await drag(left, [140, 169]);
    expect(ids()).toEqual([[], ['ab']]);
    await drag(left, [330, 60]);
    expect(ids()).toEqual([[], []]);
    await vi.waitFor(() => {
      expect(component.told).toEqual(['change', 'change', 'pane', 'change']);
    });
  });
});
