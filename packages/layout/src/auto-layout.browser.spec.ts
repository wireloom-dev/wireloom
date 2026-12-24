// The parts of a layout that only a browser has: sizes that come with the observer, and its own frames.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideFlow, type Edge, type Node, type NodeChangeset } from '@wireloom/core';
import { treeEngine } from '@wireloom/layout/d3-hierarchy';
import { injectAutoLayout } from './inject-auto-layout';

@Component({
  imports: [Wireloom],
  providers: [provideFlow()],
  template: `<wire-loom
    style="width: 600px; height: 400px"
    [(nodes)]="nodes"
    [(edges)]="edges"
    (nodeChanges)="changed($event)"
  />`,
})
class Page {
  readonly layout = injectAutoLayout({ engine: treeEngine(), nodeSpacing: 20, layerSpacing: 30, duration: 120 });
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'a' }, style: { width: '80px', height: '30px' } },
    { id: 'b', position: { x: 0, y: 0 }, data: { label: 'b' }, style: { width: '120px', height: '50px' } },
    { id: 'c', position: { x: 0, y: 0 }, data: { label: 'c' }, style: { width: '200px', height: '40px' } },
  ]);
  readonly edges = signal<Edge[]>([
    { id: 'ab', source: 'a', target: 'b' },
    { id: 'ac', source: 'a', target: 'c' },
  ]);
  moves = 0;
  changed(changes: NodeChangeset) {
    if (changes.toArray().some(({ type }) => type === 'position')) this.moves += 1;
  }
}

it('waits for the sizes of the browser and then lets the nodes travel over several frames', async () => {
  const fixture = TestBed.createComponent(Page);
  const page = fixture.componentInstance;
  // Before the first render: nothing is measured, and the flow does not know the nodes.
  expect(await page.layout.run()).toBe(true);
  expect(page.moves).toBeGreaterThan(2);
  const boxes = () =>
    Object.fromEntries(page.nodes().map(({ id, position, measured }) => [id, { ...position, ...measured }]));
  const { a, b, c } = boxes();
  expect([a, b, c].map((box) => [box?.width, box?.height])).toEqual([
    [80, 30],
    [120, 50],
    [200, 40],
  ]);
  expect(b).toMatchObject({ x: 0, y: 60 });
  expect(c).toMatchObject({ x: 140, y: 60 });

  page.nodes.update((all) => [
    ...all,
    { id: 'd', position: { x: 0, y: 0 }, data: { label: 'd' }, style: { width: '60px', height: '20px' } },
  ]);
  page.edges.update((all) => [...all, { id: 'bd', source: 'b', target: 'd' }]);
  expect(await page.layout.run()).toBe(true);
  expect(boxes()['d']).toMatchObject({ width: 60, height: 20, y: 140 });
});

it('ends a layout that waits for a size when it is taken back', async () => {
  const { layout } = TestBed.createComponent(Page).componentInstance;
  const arrived = layout.run();
  layout.cancel();
  expect(await arrived).toBe(false);
});
