import { Component, inject, signal, viewChild } from '@angular/core';
import {
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type ConnectionLineType,
  type Node,
} from '@wireloom/kernel';
import { ManualClock } from '../clock';
import { HandleRegistry, InputPipeline } from '../contracts';
import { WlFlow } from '../flow';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { SampleDriver, paneTarget, render, renderOnServer, testNode } from '../testing-internal';
import { at, onHandle, source } from './connect-harness.test-d';
import { WlConnectionLine } from './index';

@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly pipeline = inject(InputPipeline);
  readonly handles = inject(HandleRegistry);
}

@Component({
  selector: 'app-page',
  imports: [Probe, ShownNodes, WlConnectionLine, WlFlow],
  template: `
    @if (shown()) {
      <div
        wlFlow
        [(appNodes)]="nodes"
        [connectionLineType]="type()"
        autoPanOnConnect="false"
        (connectEnd)="ends.push($event)"
      >
        <app-probe />
        <svg>
          <g wlConnectionLine #line="wlConnectionLine">
            @if (line.inProgress()) {
              <path [attr.d]="line.path()" />
            }
          </g>
        </svg>
      </div>
    }
  `,
})
class Page {
  readonly shown = signal(true);
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0)]);
  readonly type = signal<ConnectionLineType>('straight');
  readonly ends: unknown[] = [];
  readonly probe = viewChild.required(Probe);
  readonly line = viewChild.required(WlConnectionLine);
}

async function dragging() {
  const page = await render(Page);
  const { handles, pipeline } = page.component.probe();
  const yes = (): boolean => true;
  handles.register({
    ...{ nodeId: 'a', id: null, type: 'source', element: page.host, position: () => 'bottom' },
    ...{ connectable: yes, connectableStart: yes, connectableEnd: yes, isValidConnection: () => undefined },
  });
  const driver = new SampleDriver(pipeline, new ManualClock());
  driver.down(source(0, 0), onHandle('a', 'source'));
  driver.move(at(300, 200), paneTarget);
  await page.fixture.whenStable();
  return { ...page, driver, path: () => page.host.querySelector('path')?.getAttribute('d') };
}

// Without a layout the flow has no size, and any point is at its side: no auto-pan here.
describe('wlConnectionLine', () => {
  it('has a path of the type of the flow, a straight one for a type nobody knows', async () => {
    const { component, fixture, path } = await dragging();
    const from = source(0, 0);
    const ends = { sourceX: from.x, sourceY: from.y, targetX: 300, targetY: 200 };
    const sides = { sourcePosition: 'bottom', targetPosition: 'top' } as const;
    expect(path()).toBe(getStraightPath(ends)[0]);
    for (const [type, expected] of [
      ['default', getBezierPath({ ...ends, ...sides })],
      ['smoothstep', getSmoothStepPath({ ...ends, ...sides })],
      ['step', getSmoothStepPath({ ...ends, ...sides, borderRadius: 0 })],
      ['unknown' as ConnectionLineType, getStraightPath(ends)],
    ] as const) {
      component.type.set(type);
      await fixture.whenStable();
      expect(path()).toBe(expected[0]);
    }
  });

  it('has none when nobody connects', async () => {
    const { component, driver, fixture, path } = await dragging();
    driver.up();
    await fixture.whenStable();
    expect([path(), component.line().path(), component.line().inProgress()]).toEqual([undefined, '', false]);
  });

  it('goes with its flow, which ends the connection', async () => {
    const { component, fixture, host, path } = await dragging();
    expect(path()).toBeDefined();
    component.shown.set(false);
    await fixture.whenStable();
    expect(host.querySelector('svg')).toBeNull();
  });

  it('is rendered on the server without a line', async () => {
    const html = await renderOnServer(Page);
    expect(html).toContain('wl-connection-line');
    expect(html).not.toContain('<path');
  });
});
