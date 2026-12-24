import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowProvider, WlFlow, injectFlow, injectViewportInitialized, type WireloomInstance } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { renderOnServer } from '../testing-internal';
import { Arrays, Canvas, row } from './flow-page.test-d';

const heard: { readonly flow: WireloomInstance; readonly zoom: number; readonly nodes: number }[] = [];

@Component({ selector: 'app-beside', template: '' })
class Beside {
  readonly flow = injectFlow();
  readonly ready = injectViewportInitialized();
}

@Component({
  selector: 'app-page',
  imports: [Arrays, Beside, Canvas, FlowProvider, WlFlow],
  template: `
    <wl-flow-provider>
      <app-beside />
      @if (shown() === 'first') {
        <div
          wlFlow
          appArrays
          #flow="wlFlow"
          fitView
          [fitViewOptions]="{ maxZoom: 0.8 }"
          [nodes]="nodes"
          [height]="height()"
          (init)="hear($event); same = $event === flow.instance"
        >
          <app-canvas />
        </div>
      } @else {
        <div wlFlow id="second" (init)="hear($event)"></div>
      }
    </wl-flow-provider>
  `,
})
class Page {
  readonly shown = signal('first');
  readonly height = signal<number | undefined>(undefined);
  readonly nodes = row().nodes;
  readonly beside = viewChild.required(Beside);
  protected same = false;
  readonly isSame = () => this.same;
  protected hear(flow: WireloomInstance): void {
    heard.push({ flow, zoom: flow.getZoom(), nodes: flow.getNodes().length });
    // An application may do anything here.
    if (flow.getNodes().length > 0) flow.updateNode('a', { hidden: true });
    void flow.fitView();
  }
}

describe('(init)', () => {
  beforeEach(() => {
    heard.length = 0;
  });

  it('gives the instance once, when the first fit is done, to each flow under a provider', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(Page);
    const page = fixture.componentInstance;
    const harness = FlowHarness.find(fixture);
    await harness.settle();
    const { flow, ready } = page.beside();
    expect(ready()).toBe(true);
    expect(heard).toEqual([{ flow, zoom: 0.8, nodes: 3 }]);
    expect(heard[0]?.flow).toBe(flow);
    expect(page.isSame()).toBe(true);
    expect(flow.getNode('a')?.hidden).toBe(true);

    // The viewport can stop being ready and start again.
    page.height.set(0);
    await harness.settle();
    page.height.set(300);
    await harness.settle();
    expect(heard).toHaveLength(1);

    page.shown.set('second');
    await fixture.whenStable();
    expect(heard).toHaveLength(2);
    expect(heard[1]).toMatchObject({ nodes: 0 });
    expect(heard[1]?.flow).toBe(flow);
    expect(flow.id()).toBe('second');
  });

  it('waits for the size of the container', async () => {
    TestBed.configureTestingModule({
      providers: [provideWireloomTesting({ containerSize: { width: 0, height: 0 } })],
    });
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    expect(fixture.componentInstance.beside().ready()).toBe(false);
    expect(heard).toEqual([]);
  });

  it('is not told on the server', async () => {
    expect(await renderOnServer(Page)).toContain('wl-flow');
    expect(heard).toEqual([]);
  });
});
