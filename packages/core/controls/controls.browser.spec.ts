// The controls in a real browser: the keyboard, what the mouse does over them, and what hydration keeps.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Node } from '@wireloom/kernel';
import { userEvent } from 'vitest/browser';
import { render, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { ControlButton, Controls } from './public-api';

@Component({
  selector: 'app-root',
  imports: [ControlButton, Controls, Wireloom],
  template: `
    <div style="width: 600px; height: 400px">
      <wire-loom [nodes]="nodes" [(viewport)]="viewport" [maxZoom]="2">
        <wl-controls (interactiveChange)="events.push($event)" (fitView)="events.push('fit')">
          <wl-control-button ariaLabel="Mine" (click)="events.push('mine')">m</wl-control-button>
        </wl-controls>
      </wire-loom>
    </div>
  `,
  styleUrl: '../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes: Node[] = [testNode('a', 0, 0), testNode('b', 300, 200)];
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
  readonly events: (string | boolean)[] = [];
}

const find = (selector: string): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(selector);
  if (!found) throw new Error(`Nothing matches ${selector}.`);
  return found;
};
const button = (name: string) => find(`.angular-flow__controls-${name}`);

describe('<wl-controls> in a browser', () => {
  it('has buttons of the size of upstream at the bottom left, one below the other', async () => {
    const { element } = await render(Page);
    const flow = element('wire-loom').getBoundingClientRect();
    const boxes = [...element('wl-controls').querySelectorAll('button')].map((each) => each.getBoundingClientRect());
    expect(boxes.map(({ x, width, height }) => [x - flow.x, width, height])).toEqual(
      Array.from({ length: 5 }, () => [15, 26, 26]),
    );
    expect(boxes.slice(1).map((box, index) => box.y - (boxes[index]?.y ?? 0))).toEqual([26, 26, 26, 26]);
    expect(flow.bottom - (boxes.at(-1)?.bottom ?? 0)).toBe(15);
  });

  it('can be reached with Tab and pressed with Enter and with Space', async () => {
    const { component, fixture } = await render(Page);
    const press = async (keys: string) => {
      await userEvent.keyboard(keys);
      await fixture.whenStable();
    };
    button('zoomin').focus();
    await press('{Enter}');
    expect(component.viewport().zoom).toBeCloseTo(1.2);
    await press('{Tab}');
    expect(document.activeElement).toBe(button('zoomout'));
    await press(' ');
    await vi.waitFor(() => {
      expect(component.viewport().zoom).toBeCloseTo(1);
    });
    await press('{Tab}{Enter}');
    await vi.waitFor(() => {
      expect(component.events).toEqual(['fit']);
    });
    await press('{Tab} ');
    expect(component.events).toEqual(['fit', false]);
    await press('{Tab}{Enter}');
    expect(component.events).toEqual(['fit', false, 'mine']);
    await press('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(button('interactive'));
  });

  it('does not pan or zoom the flow, also over a disabled button', async () => {
    const { component, fixture, element } = await render(Page);
    const pane = element('.angular-flow__pane');
    const to = { targetPosition: { x: 400, y: 100 } };
    await userEvent.dblClick(button('interactive'));
    await userEvent.dragAndDrop(button('fitview'), pane, to);
    await userEvent.dragAndDrop(element('wl-control-button button'), pane, to);
    await fixture.whenStable();
    expect(component.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });

    component.viewport.set({ x: 0, y: 0, zoom: 2 });
    await fixture.whenStable();
    expect(button('zoomin').disabled).toBe(true);
    // A disabled button takes no pointer, as the stylesheet says, so the press is on the controls behind it.
    const { x, y, width, height } = button('zoomin').getBoundingClientRect();
    expect(document.elementFromPoint(x + width / 2, y + height / 2)).toBe(element('wl-controls'));
    await userEvent.dragAndDrop(element('wl-controls'), pane, {
      sourcePosition: { x: 13, y: 13 },
      ...to,
    });
    expect(component.viewport()).toEqual({ x: 0, y: 0, zoom: 2 });

    // The same on the pane pans.
    await userEvent.dragAndDrop(pane, pane, { sourcePosition: { x: 200, y: 100 }, ...to });
    await vi.waitFor(() => {
      expect(component.viewport().x).not.toBe(0);
    });
  });
});

const providers = [provideClientHydration()];

describe('hydration of the controls', () => {
  it('reports nothing, keeps every element, and the buttons work', async () => {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const states = () =>
      [...document.querySelectorAll('wl-controls button')].map((each) => [
        each.getAttribute('aria-label'),
        each.hasAttribute('disabled'),
        each.querySelector('path')?.getAttribute('d'),
      ]);
    const server = elements();
    const before = states();
    expect(before.length).toBe(5);
    expect(document.querySelector('[ngh]')).not.toBeNull();

    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(document.body, { childList: true, subtree: true });
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    changes.push(...observer.takeRecords());
    observer.disconnect();

    expect(document.querySelector('[ngh]')).toBeNull();
    const now = elements();
    expect(now.length).toBe(server.length);
    expect(now.filter((element, index) => element !== server[index])).toEqual([]);
    const moved = changes.flatMap((change) => [...change.addedNodes, ...change.removedNodes]);
    expect(moved.filter((node) => node.nodeType === 1)).toEqual([]);
    expect(states()).toEqual(before);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();

    button('zoomin').click();
    await app.whenStable();
    expect((app.components[0]?.instance as Page).viewport().zoom).toBeCloseTo(1.2);
    app.destroy();
  });
});
