import { Component, ViewEncapsulation, signal, type Provider, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';

/* A flow in the page of the browser, for the specs. With this name the file is type checked, linted and not shipped. */

/** Every node of the tests is as large as this. */
export const nodeSize = { width: 100, height: 40 };

@Component({
  selector: 'app-canvas-page',
  imports: [Wireloom],
  template: `<wire-loom
    style="position: fixed; top: 0; left: 0; width: 600px; height: 400px"
    [style.--xy-edge-stroke]="ink()"
    [(nodes)]="nodes"
    [(edges)]="edges"
    [(viewport)]="viewport"
    [elevateEdgesOnSelect]="raises()"
    [zIndexMode]="order()"
    [edgesReconnectable]="reconnectable()"
    [elementsSelectable]="selectable()"
    [disableKeyboardA11y]="silent()"
    [forceColorMode]="scheme()"
    [defaultMarkerColor]="markerColor()"
    [proOptions]="{ hideAttribution: true }"
  />`,
  encapsulation: ViewEncapsulation.None,
})
export class CanvasPage {
  readonly nodes = signal<Node[]>([]);
  readonly edges = signal<Edge[]>([]);
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
  readonly raises = signal(false);
  readonly order = signal<'basic' | 'manual'>('basic');
  readonly reconnectable = signal(false);
  readonly selectable = signal(true);
  readonly silent = signal(false);
  readonly scheme = signal<'light' | 'dark'>('light');
  /** The variable of the theme for the colour of the lines. */
  readonly ink = signal<string | null>(null);
  readonly markerColor = signal<string | null>('#b1b1b7');
}

/** A node of the tests. */
export const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({
  id,
  position: { x, y },
  data: { label: id },
  ...more,
});

/** Opens the page, after `prepare` has given it a graph. `look` is a component that brings the stylesheet. */
export async function openPage(prepare: (page: CanvasPage) => void, providers: Provider[] = [], look?: Type<unknown>) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideWireloomTesting({ nodeSize, containerSize: { width: 600, height: 400 } }), ...providers],
  });
  if (look) TestBed.createComponent(look);
  const fixture = TestBed.createComponent(CanvasPage);
  prepare(fixture.componentInstance);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  const root = fixture.nativeElement as HTMLElement;
  return {
    page: fixture.componentInstance,
    fixture,
    flow,
    root,
    find: (selector: string) => root.querySelector(selector),
    canvas: () => root.querySelector('canvas'),
    /** The edges that are SVG now. */
    svgIds: () => [...root.querySelectorAll('.angular-flow__edge')].map((edge) => edge.getAttribute('data-id')),
  };
}
