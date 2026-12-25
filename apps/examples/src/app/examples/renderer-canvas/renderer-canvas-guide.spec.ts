// The samples of docs/guides/plugins/renderer-canvas.md, used as an application would, against the built packages.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { appConfig } from '../../../../../docs/src/samples/plugins/renderer-canvas/app-config';
import { LargeFlow } from '../../../../../docs/src/samples/plugins/renderer-canvas/large-flow';
import { fakeContext } from './fake-context';

@Component({ imports: [Wireloom], template: `<wire-loom [nodes]="nodes()" [edges]="edges()" [minZoom]="0.1" />` })
class Plain {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', position: { x: 0, y: 200 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

let texts: string[];
beforeEach(() => {
  texts = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext(texts));
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('draws the edges of one component on a canvas', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(LargeFlow);
  await FlowHarness.find(fixture).settle();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelectorAll('canvas')).toHaveLength(1);
  expect(root.querySelectorAll('.angular-flow__edge')).toHaveLength(0);
  expect(texts).toContain('bill');
});

it('has the options for a whole application', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...appConfig.providers] });
  const fixture = TestBed.createComponent(Plain);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelector('[aria-label="1 Verbindungen"]')).not.toBeNull();
  expect(root.querySelectorAll('.angular-flow__node')).not.toHaveLength(0);
  await flow.runtime.viewport.zoomTo(0.3);
  await flow.settle();
  expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(0);
});
