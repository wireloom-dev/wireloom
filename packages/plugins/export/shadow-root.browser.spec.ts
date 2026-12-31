import { Component, ViewEncapsulation, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, type Node } from '@wireloom/core';
import { read } from './export-page.test-d';
import { WlExport } from './public-api';

@Component({
  selector: 'app-shadow',
  imports: [WlExport, Wireloom],
  template: `<wire-loom wlExport style="width: 600px; height: 400px" [nodes]="nodes" />`,
  styleUrl: '../../core/styles/style.css',
  encapsulation: ViewEncapsulation.ShadowDom,
})
class Shadow {
  readonly export = viewChild.required(WlExport);
  readonly nodes: Node[] = [{ id: 'a', position: { x: 10, y: 20 }, width: 100, height: 40, data: { label: 'A' } }];
}

it('a picture of a flow in a shadow root has the look it has there', async () => {
  const fixture = TestBed.createComponent(Shadow);
  const host = fixture.nativeElement as HTMLElement;
  document.body.append(host);
  await fixture.whenStable();
  const node = () => host.shadowRoot?.querySelector('.angular-flow__node');
  await expect.poll(() => getComputedStyle(node() ?? host).visibility).toBe('visible');
  const picture = await fixture.componentInstance.export().toSvg({ padding: 0 });
  expect(picture).toMatchObject({ width: 100, height: 40, problems: [] });
  const { text, words } = await read(picture);
  expect(words).toContain('A');
  // The border of the node, which only the stylesheet in the shadow root gives it.
  expect(text).toContain('border-top-style:solid');
  TestBed.resetTestingModule();
  document.body.replaceChildren();
});
