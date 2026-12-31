// Edges on a canvas in a component with a shadow root, with a colour that is set on the page around it.
import { Component, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Edge, type Node } from '@wireloom/core';
import { provideCanvasEdgeLayer } from './public-api';

@Component({
  selector: 'app-shadow',
  imports: [Wireloom],
  template: `<wire-loom style="width: 400px; height: 300px" [nodes]="nodes" [edges]="edges" />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
class Shadow {
  readonly nodes: Node[] = [
    { id: 'a', position: { x: 20, y: 20 }, data: { label: 'A' } },
    { id: 'b', position: { x: 20, y: 220 }, data: { label: 'B' } },
  ];
  readonly edges: Edge[] = [{ id: 'ab', source: 'a', target: 'b', type: 'straight', style: { 'stroke-width': '6' } }];
}

it('are drawn in a shadow root, with the variables of the page', async () => {
  TestBed.configureTestingModule({ providers: [provideCanvasEdgeLayer()] });
  const fixture = TestBed.createComponent(Shadow);
  const host = fixture.nativeElement as HTMLElement;
  host.style.setProperty('--xy-edge-stroke', 'rgb(255, 0, 0)');
  document.body.append(host);
  await fixture.whenStable();
  const canvas = () => host.shadowRoot?.querySelector('canvas');
  /** The colours of the canvas in the middle between the nodes, where only the edge is. */
  const colours = (): string[] => {
    const drawn = canvas();
    const image = drawn?.getContext('2d')?.getImageData(0, Math.round(drawn.height / 2), drawn.width, 1).data ?? [];
    const found = new Set<string>();
    for (let at = 0; at < image.length; at += 4) if (image[at + 3] === 255) found.add(image.slice(at, at + 3).join());
    return [...found];
  };
  await expect.poll(colours).toEqual(['255,0,0']);
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});
