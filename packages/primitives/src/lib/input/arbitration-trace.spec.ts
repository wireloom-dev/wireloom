import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { WlFlow } from '@wireloom/primitives';
import { Arrays, Canvas, row } from '../api/flow-page.test-d';

@Component({
  imports: [Arrays, Canvas, WlFlow],
  template: '<div wlFlow appArrays [nodes]="nodes"><app-canvas /></div>',
})
class Page {
  readonly nodes = row().nodes;
}

it('tells the diagnostics which gesture asked for a press, which one got it and why', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const flow = FlowHarness.find(TestBed.createComponent(Page));
  await flow.settle();
  const log = vi.spyOn(flow.runtime.diagnostics, 'log').mockImplementation(() => undefined);
  await flow.node('a').drag({ x: 10, y: 0 });
  const lines = log.mock.calls.filter(([topic]) => topic === 'gesture').map(([, gesture, what]) => [gesture, what]);
  expect(lines).toContainEqual(['node-drag', 'may ask: a-node-is-dragged']);
  expect(lines).toContainEqual(['marquee', expect.stringMatching(/^may not ask: /)]);
  expect(lines.filter(([gesture, what]) => gesture === 'node-drag' && !String(what).startsWith('may'))).toEqual([
    ['node-drag', 'claims'],
    ['node-drag', 'starts'],
    ['node-drag', 'ends'],
  ]);
});
