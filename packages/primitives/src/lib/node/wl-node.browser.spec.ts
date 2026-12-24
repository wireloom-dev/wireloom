import { Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import type { Node } from '@wireloom/kernel';
import { userEvent } from 'vitest/browser';
import { WlFlow } from '../flow';
import { render } from '../testing-internal';
import type { NodeEvent } from '../types';
import { WlNodeView } from './index';
import { ShownNodes, change } from './shown-nodes.test-d';

/** Plain elements with nothing but the stylesheet of the primitives. */
@Component({
  imports: [ShownNodes, WlFlow, WlNodeView],
  template: `
    <div style="width: 600px; height: 400px">
      <div wlFlow [(appNodes)]="nodes" (nodeClick)="clicks.push($event)">
        @for (id of ['a', 'b']; track id) {
          <button wlNodeView class="card" [id]="id"><i [style.width.px]="content()"></i></button>
        }
      </div>
    </div>
  `,
  styles: '.card { padding: 0; border: 0 } .card i { display: block; height: 30px }',
  styleUrl: '../../../styles/primitives.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<readonly Node[]>([
    { id: 'a', position: { x: 10, y: 20 }, data: {} },
    { id: 'b', position: { x: 200, y: 50 }, data: {}, width: 90, height: 60 },
  ]);
  readonly content = signal(80);
  readonly clicks: NodeEvent[] = [];
  readonly flow = viewChild.required(ShownNodes);
}

const cards = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>('.card')];

describe('wlNodeView on a plain element with primitives.css', () => {
  it('is measured, placed and shown', async () => {
    const { component, element, host } = await render(Page);
    await vi.waitFor(() => {
      expect(cards(host).map((card) => getComputedStyle(card).visibility)).toEqual(['visible', 'visible']);
    });
    const { state } = component.flow();
    expect(state.measured('a')).toEqual({ width: 80, height: 30 });
    const corner = element('[wlFlow]').getBoundingClientRect();
    const boxes = cards(host).map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      return [x - corner.x, y - corner.y, width, height];
    });
    expect(boxes).toEqual([
      [10, 20, 80, 30],
      [200, 50, 90, 60],
    ]);
  });

  it('follows its content, and is measured again after its node was replaced', async () => {
    const { component, fixture } = await render(Page);
    const { state } = component.flow();
    await vi.waitFor(() => {
      expect(state.measured('a')?.width).toBe(80);
    });
    component.content.set(120);
    await fixture.whenStable();
    await vi.waitFor(() => {
      expect(state.measured('a')?.width).toBe(120);
    });
    component.nodes.set([{ id: 'a', position: { x: 0, y: 0 }, data: {} }]);
    await fixture.whenStable();
    await vi.waitFor(() => {
      expect(state.measured('a')?.width).toBe(120);
    });
  });

  it('hears a real click, wherever it lands inside the node', async () => {
    const { component, element, fixture, host } = await render(Page);
    await vi.waitFor(() => {
      expect(cards(host)[0]?.style.visibility).toBe('');
    });
    await userEvent.click(element('.card i'));
    expect(component.clicks.map(({ node }) => node.id)).toEqual(['a']);
    component.nodes.update(change('a', { selected: true }));
    await fixture.whenStable();
    await userEvent.click(element('.card'));
    expect(component.clicks[1]?.node.selected).toBe(true);
  });
});
