import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import {
  EdgesState,
  FLOW_OVERRIDES,
  FlowTransactions,
  InputPipeline,
  EDGE_CONTEXT,
  WlEdgeView,
  WlFlow,
  WlPortal,
  WlPortalOutlet,
} from '@wireloom/primitives';
import { userEvent } from 'vitest/browser';
import { provideFake, render } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { EdgeLabel, EdgeLabelRenderer, ViewportPortal } from './index';

/** The part of the stylesheets that places the layers, and a viewport that is moved and zoomed. */
const styles = `
  .page { position: absolute; left: 0; top: 0; width: 600px; height: 400px; }
  .page .layer, .page .angular-flow__viewport > div { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .page .viewport, .page .angular-flow__viewport {
    position: absolute; left: 0; top: 0; width: 100%; height: 100%;
    transform: translate(100px, 50px) scale(2) !important; transform-origin: 0 0 !important;
  }
  .page .box { width: 40px; height: 20px; }
  .page .angular-flow__edge-label { position: absolute; pointer-events: all; background: rgb(255, 0, 0); }
`;

/** Another component of an application, with nothing but the public API. */
@Component({
  selector: 'app-toolbar',
  imports: [WlPortal],
  template: `<div *wlPortal="'root'" class="box toolbar"></div>`,
})
class Toolbar {}

@Component({
  imports: [EdgeLabelRenderer, Toolbar, ViewportPortal, Wireloom],
  template: `
    <div class="page">
      <wire-loom>
        <wl-viewport-portal><div class="box portal"></div></wl-viewport-portal>
        <wl-edge-label-renderer><div class="box label"></div></wl-edge-label-renderer>
        <app-toolbar />
      </wire-loom>
    </div>
  `,
  styles,
  encapsulation: ViewEncapsulation.None,
})
class FlowPage {}

@Component({
  selector: 'app-edge',
  imports: [EdgeLabel],
  providers: [
    { provide: WlEdgeView, useValue: { id: () => 'e', labelPosition: () => ({ x: 0, y: 0 }) } },
    { provide: EDGE_CONTEXT, useValue: { id: () => 'e' } },
  ],
  template: `
    <wl-edge-label x="100" y="60" selectEdgeOnClick><div class="box centred"></div></wl-edge-label>
    <wl-edge-label x="100" y="60" width="80" height="30" transparent>sized</wl-edge-label>
  `,
})
class CustomEdge {}

@Component({
  imports: [CustomEdge, WlFlow, WlPortalOutlet],
  template: `
    <div wlFlow class="page">
      <svg><app-edge /></svg>
      <div class="viewport"><div class="layer" wlPortalOutlet="edge-labels"></div></div>
    </div>
  `,
  styles,
  encapsulation: ViewEncapsulation.None,
})
class LabelPage {
  readonly pipeline = viewChild.required(WlFlow, { read: InputPipeline });
}

/** Position and size on the screen, relative to the page. */
function boxOf(element: HTMLElement): number[] {
  const page = element.closest('.page')?.getBoundingClientRect() ?? new DOMRect();
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x - page.x, y - page.y, width, height].map(Math.round);
}

describe('portals in a viewport that is moved and zoomed', () => {
  it('move and scale with it, except in the root layer', async () => {
    const { element } = await render(FlowPage);
    expect(boxOf(element('.portal'))).toEqual([100, 50, 80, 40]);
    expect(boxOf(element('.label'))).toEqual([100, 50, 80, 40]);
    expect(boxOf(element('.toolbar')).slice(2)).toEqual([40, 20]);
  });
});

describe('<wl-edge-label>', () => {
  it('has its middle on the point', async () => {
    const { host } = await render(LabelPage);
    const [plain, sized] = [...host.querySelectorAll<HTMLElement>('.angular-flow__edge-label')];
    if (!plain || !sized) throw new Error('The labels are missing.');
    // The point is at (100 * 2 + 100, 60 * 2 + 50) on the screen.
    expect(boxOf(plain)).toEqual([300 - 40, 170 - 20, 80, 40]);
    expect(boxOf(sized)).toEqual([300 - 80, 170 - 30, 160, 60]);
    expect(getComputedStyle(plain).backgroundColor).toBe('rgb(255, 0, 0)');
    expect(getComputedStyle(sized).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('selects its edge with a real click, which is not a click on the pane behind it', async () => {
    const written: unknown[] = [];
    const services = [
      provideFake(EdgesState, {
        zIndex: () => 0,
        edge: (id) => ({ id, source: 's', target: 't' }),
        selectedIds: signal([]),
      }),
      provideFake(FlowTransactions, {
        commit: ({ edgeChanges = [] }) => {
          written.push(...edgeChanges);
          return undefined;
        },
      }),
    ];
    const { component, element, host } = await render(LabelPage, [{ provide: FLOW_OVERRIDES, useValue: services }]);
    component.pipeline().onTarget('root', 'click', () => written.push('root'));
    // The second label of the edge lies on top and does not select.
    const [, sized] = [...host.querySelectorAll<HTMLElement>('.angular-flow__edge-label')];
    if (!sized) throw new Error('The label is missing.');
    await userEvent.click(sized);
    expect(written).toEqual([]);
    sized.style.pointerEvents = 'none';
    await userEvent.click(element('.centred'));
    expect(written).toEqual([{ id: 'e', type: 'select', selected: true }]);
  });
});
