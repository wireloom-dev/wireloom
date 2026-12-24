import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { HandleBounds, Node, Position } from '@wireloom/kernel';
import { ElementRegistry, FlowMeasurer, HandleRegistry, NodesState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { render } from '../testing-internal';
import { WlHandle } from './index';

/** Counts how often each node is measured, from here on. */
@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly nodes = inject(NodesState);
  readonly handles = inject(HandleRegistry);
  readonly elements = inject(ElementRegistry);
  readonly measurer = inject(FlowMeasurer);
  readonly measured: string[] = [];

  constructor() {
    const measure = this.nodes.setMeasurements.bind(this.nodes);
    vi.spyOn(this.nodes, 'setMeasurements').mockImplementation((measurements) => {
      this.measured.push(...measurements.map(({ id }) => id));
      measure(measurements);
    });
  }
}

interface Port {
  readonly key: number;
  readonly id: string;
  readonly position: Position;
  readonly left: number;
}

const template = `
  <div style="width: 600px; height: 400px">
    <div wlFlow [(appNodes)]="nodes">
      <app-probe />
      @for (node of nodes(); track node.id) {
        <section wlNodeView [id]="node.id">
          @for (port of ports(); track port.key) {
            @if (node.id === 'a') {
              <button wlHandle [id]="port.id" [position]="port.position" [style.left.px]="port.left"></button>
            }
          }
          <i wlHandle type="target" [style.left.px]="0"></i>
        </section>
      }
    </div>
  </div>
`;
const styles = `
  section { width: 100px; height: 40px }
  section > * { position: absolute; top: 10px; width: 8px; height: 6px; padding: 0; border: 0 }
`;

class Canvas {
  readonly nodes = signal<readonly Node[]>(
    ['a', 'b'].map((id, i) => ({ id, position: { x: i * 200, y: 0 }, data: {} })),
  );
  readonly ports = signal<readonly Port[]>([
    { key: 1, id: 'one', position: 'left', left: 0 },
    { key: 2, id: 'two', position: 'right', left: 50 },
  ]);
}

/** Plain elements with nothing but the stylesheet of the primitives. */
@Component({
  imports: [Probe, ShownNodes, WlFlow, WlHandle, WlNodeView],
  template,
  styles,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page extends Canvas {}

@Component({
  imports: [Probe, ShownNodes, WlFlow, WlHandle, WlNodeView],
  template,
  styles,
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
class ShadowPage extends Canvas {}

async function measuredPage(page: typeof Page | typeof ShadowPage = Page) {
  const rendered = await render<Canvas>(page);
  const { fixture } = rendered;
  const probe = fixture.debugElement.query(By.directive(Probe)).componentInstance as Probe;
  const places = (id = 'a') =>
    probe.nodes.handles(id)?.source?.map((handle: HandleBounds) => [handle.id, handle.position, handle.x]);
  await expect.poll(() => places()).toHaveLength(2);
  // The browser reports each new element once more; nothing has changed, so nothing is measured for it.
  for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
  probe.measured.length = 0;
  return { ...rendered, probe, places, settle: () => fixture.whenStable() };
}

describe('wlHandle on a plain element with primitives.css', () => {
  it('is measured with its node', async () => {
    const { probe, places } = await measuredPage();
    expect(places()).toEqual([
      ['one', 'left', 0],
      ['two', 'right', 50],
    ]);
    expect(probe.nodes.handles('b')).toMatchObject({ source: null, target: [{ x: 0, y: 10, width: 8, height: 6 }] });
  });

  it('has its node, and no other one, measured once when handles come, change and move', async () => {
    const { component, probe, places } = await measuredPage();
    component.ports.update((ports) => [...ports, { key: 3, id: 'three', position: 'top', left: 80 }]);
    await expect.poll(() => places()).toHaveLength(3);
    expect(probe.measured.splice(0)).toEqual(['a']);

    component.ports.update(([first, ...rest]) => [{ ...first, position: 'bottom', left: 20 } as Port, ...rest]);
    await expect.poll(() => places()?.[0]).toEqual(['one', 'bottom', 20]);
    expect(probe.measured.splice(0)).toEqual(['a']);

    component.ports.update(([first, ...rest]) => [{ ...first, id: 'first' } as Port, ...rest]);
    await expect.poll(() => places()?.[0]).toEqual(['first', 'bottom', 20]);
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(probe.measured.splice(0)).toEqual(['a']);
  });

  it('is gone with its bounds in the task that removes it', async () => {
    const { component, element, probe, places } = await measuredPage();
    const [root, button] = [element('[wlFlow]'), element('button')];
    component.ports.update((ports) => ports.slice(1));
    TestBed.tick();
    expect(places()).toEqual([['two', 'right', 50]]);
    expect(probe.handles.handlesOf('a').map(({ id }) => id)).toEqual([null, 'two']);
    expect(probe.elements.resolve([button, root], root).part).toEqual({ kind: 'root' });
    expect(probe.measured).toEqual(['a']);
  });

  it('is measured on request when only a stylesheet has moved it', async () => {
    const { element, probe, places } = await measuredPage();
    element('button').style.transform = 'translateX(7px)';
    probe.measurer.request(['a']);
    await expect.poll(() => places()?.[0]).toEqual(['one', 'left', 7]);
  });

  it('is found without its classes and attributes', async () => {
    const { component, element, host, probe, places, settle } = await measuredPage();
    for (const handle of host.querySelectorAll('button, i')) {
      handle.className = 'renamed';
      for (const { name } of [...handle.attributes])
        if (!['class', 'style'].includes(name)) handle.removeAttribute(name);
    }
    component.ports.update((ports) => ports.map((port) => ({ ...port, position: 'top' })));
    await settle();
    await expect
      .poll(() => places())
      .toEqual([
        ['one', 'top', 0],
        ['two', 'top', 50],
      ]);
    const root = element('[wlFlow]');
    expect(probe.elements.resolve([element('button'), root], root).part).toMatchObject({
      kind: 'handle',
      handleId: 'one',
    });
  });

  it('works inside shadow DOM', async () => {
    const { host, places } = await measuredPage(ShadowPage);
    expect(host.querySelector('button')).toBeNull();
    expect(places()).toEqual([
      ['one', 'left', 0],
      ['two', 'right', 50],
    ]);
  });
});
