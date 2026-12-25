// The samples of docs/guides/plugins/renderer-webgl.md, used as an application would, against the built packages.
// jsdom has no WebGL, so here the canvas stands in for it; packages/renderers/webgl has the tests in a browser.
import { Component, signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { appConfig } from '../../../../../docs/src/samples/plugins/renderer-webgl/app-config';
import { LargeFlow } from '../../../../../docs/src/samples/plugins/renderer-webgl/large-flow';
import { fakeContexts } from './fake-contexts';

@Component({ imports: [Wireloom], template: `<wire-loom [nodes]="nodes()" [edges]="edges()" [minZoom]="0.1" />` })
class Plain {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: {} },
    { id: 'b', position: { x: 0, y: 200 }, data: {} },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
}

let asked: string[];
beforeEach(() => {
  asked = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(fakeContexts(asked));
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('asks the browser for WebGL in one component, and has no edge in SVG', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(LargeFlow);
  // jsdom needs seconds for the 20,000 edges of the sample, and a few show the same.
  const { edges } = fixture.componentInstance as unknown as { edges: WritableSignal<Edge[]> };
  expect(edges()).toHaveLength(20_000);
  edges.update((all) => all.slice(0, 100));
  await FlowHarness.find(fixture).settle();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelectorAll('canvas')).toHaveLength(2);
  expect(root.querySelectorAll('.angular-flow__edge')).toHaveLength(0);
  expect(asked).toContain('webgl2');
});

it('has the options of the canvas for a whole application', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting(), ...appConfig.providers] });
  const fixture = TestBed.createComponent(Plain);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelectorAll('.angular-flow__node')).not.toHaveLength(0);
  await flow.runtime.viewport.zoomTo(0.3);
  await flow.settle();
  expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(0);
});
