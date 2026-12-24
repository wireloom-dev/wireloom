import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideFlow } from '@wireloom/core';
import { FlowHarness } from '@wireloom/primitives/testing';
import { Page } from './animation-page.test-d';
import { injectNodeAnimation } from './public-api';

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<div style="width: 600px; height: 400px">
    <wire-loom [(nodes)]="nodes" [(edges)]="edges" [edgeTypes]="edgeTypes" />
  </div>`,
  encapsulation: ViewEncapsulation.None,
})
class InBrowser extends Page {
  readonly animation = injectNodeAnimation();

  constructor() {
    super();
    this.edges.set([{ id: 'ab', source: 'a', target: 'b', type: 'animated' }]);
  }
}

const nextFrames = (count: number): Promise<void> =>
  new Promise((resolve) => {
    const next = (left: number): void => {
      if (left === 0) resolve();
      else
        requestAnimationFrame(() => {
          next(left - 1);
        });
    };
    next(count);
  });

describe('in a browser', () => {
  it('moves nodes and markers on the frames of the browser', async () => {
    const fixture = TestBed.createComponent(InBrowser);
    const flow = FlowHarness.find(fixture);
    await fixture.whenStable();
    const marker = (): string | null | undefined =>
      (fixture.nativeElement as HTMLElement).querySelector('.wl-animated-edge__marker')?.getAttribute('transform');
    await nextFrames(3);
    const first = marker();
    await nextFrames(3);
    expect(marker()).not.toBe(first);

    const done = fixture.componentInstance.animation.animateNodes([{ id: 'a', position: { x: 100, y: 0 } }], {
      duration: 80,
    });
    await expect(done).resolves.toBe(true);
    expect(flow.runtime.nodes.node('a')?.position).toEqual({ x: 100, y: 0 });
  });
});
