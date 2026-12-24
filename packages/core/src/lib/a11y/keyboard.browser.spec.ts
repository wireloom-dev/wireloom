// A diagram without a pointer, in a real browser: its own Tab order, focus ring, scrolling and hydration.
import { APP_ID, Component, ViewEncapsulation, signal, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Edge, Node } from '@wireloom/kernel';
import { ViewportState, WlFlow } from '@wireloom/primitives';
import { userEvent } from 'vitest/browser';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';

@Component({
  selector: 'app-root',
  imports: [Wireloom],
  template: `
    <button id="before">before</button>
    <!-- The frame of a test is 414 pixels wide. -->
    <div style="width: 380px; height: 400px">
      <wire-loom
        id="flow"
        [(nodes)]="nodes"
        [(edges)]="edges"
        [nodesFocusable]="focusable()"
        [autoPanOnNodeFocus]="autoPan()"
      />
    </div>
    <div style="height: 3000px"></div>
  `,
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes = signal<Node[]>([
    { id: 'a', position: { x: 50, y: 100 }, data: { label: 'a' } },
    { id: 'b', position: { x: 190, y: 250 }, data: { label: 'b' } },
    { id: 'far', position: { x: 2000, y: 1500 }, data: { label: 'far' }, ariaRole: 'button' },
  ]);
  readonly edges = signal<Edge[]>([{ id: 'ab', source: 'a', target: 'b' }]);
  readonly focusable = signal(true);
  readonly autoPan = signal(true);
  readonly viewport = viewChild.required(WlFlow, { read: ViewportState });
}

async function show() {
  const page = await render(Page);
  const { component, fixture, element } = page;
  await vi.waitFor(() => {
    expect(component.viewport().initialized()).toBe(true);
    expect(getComputedStyle(element('.angular-flow__node')).visibility).toBe('visible');
  });
  const press = async (keys: string): Promise<void> => {
    await userEvent.keyboard(keys);
    await fixture.whenStable();
  };
  return {
    ...page,
    press,
    focused: () => document.activeElement?.getAttribute('data-id'),
    node: (id: string) => element(`.angular-flow__node[data-id="${id}"]`),
    said: () => element('#angular-flow__aria-live-flow').textContent.trim(),
  };
}

describe('<wire-loom> with the keyboard', () => {
  it('is not scrolled by the browser when a node outside gets the focus', async () => {
    const { component, fixture, element, node } = await show();
    component.autoPan.set(false);
    await fixture.whenStable();
    node('far').focus();
    await fixture.whenStable();
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect([element('wire-loom').scrollLeft, element('wire-loom').scrollTop]).toEqual([0, 0]);
  });

  it('is reached with Tab, selected with Enter, moved with the arrows and left with Escape', async () => {
    const { component, element, press, focused, node, said } = await show();
    element('#before').focus();
    await press('{Tab}');
    expect(focused()).toBe('ab');
    await press('{Tab}');
    expect(focused()).toBe('a');
    expect(node('a').matches(':focus-visible')).toBe(true);
    await press('{Enter}');
    expect(node('a').classList).toContain('selected');
    await press('{ArrowDown}{ArrowDown}');
    expect(component.nodes()[0]?.position).toEqual({ x: 50, y: 110 });
    expect(said()).toBe('Moved selected node down. New position, x: 50, y: 110');
    // The page can scroll, and has not.
    expect(document.documentElement.scrollHeight).toBeGreaterThan(window.innerHeight);
    expect(window.scrollY).toBe(0);
    await press('{Escape}');
    expect(node('a').classList).not.toContain('selected');
    expect(document.activeElement).toBe(document.body);
  });

  it('deletes with Backspace what the keyboard selected', async () => {
    const { component, element, press, focused } = await show();
    element('#before').focus();
    await press('{Tab}{Tab}');
    expect(focused()).toBe('a');
    await press(' ');
    await press('{Backspace}');
    await vi.waitFor(() => {
      expect(component.nodes().map(({ id }) => id)).toEqual(['b', 'far']);
    });
    expect(component.edges()).toEqual([]);
  });

  it('brings a node into view that gets the focus outside of it', async () => {
    const { component, fixture, element, press, focused, node } = await show();
    element('#before').focus();
    await press('{Tab}{Tab}{Tab}');
    expect(focused()).toBe('b');
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    await press('{Tab}');
    expect(focused()).toBe('far');
    await fixture.whenStable();
    const flow = element('wire-loom').getBoundingClientRect();
    const box = node('far').getBoundingClientRect();
    expect(box.x + box.width / 2 - flow.x).toBeCloseTo(flow.width / 2, 0);
    expect(box.y + box.height / 2 - flow.y).toBeCloseTo(flow.height / 2, 0);
  });

  it('leaves the viewport where it is without autoPanOnNodeFocus', async () => {
    const { component, fixture, node } = await show();
    component.autoPan.set(false);
    await fixture.whenStable();
    node('far').focus();
    await fixture.whenStable();
    expect(component.viewport().viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('has only the elements in the tab order that are focusable, with their role', async () => {
    const { component, fixture, node } = await show();
    expect([node('a').getAttribute('role'), node('far').getAttribute('role')]).toEqual(['group', 'button']);
    component.focusable.set(false);
    component.nodes.update((nodes) => nodes.map((each) => (each.id === 'b' ? { ...each, focusable: true } : each)));
    await fixture.whenStable();
    expect(['a', 'b', 'far'].map((id) => node(id).getAttribute('tabindex'))).toEqual([null, '0', null]);
  });
});

it('hydrates the descriptions and the live region as the server sent them', async () => {
  // Files share a page, and an id may be used once in it.
  const providers = [provideClientHydration(), { provide: APP_ID, useValue: 'keyboard' }];
  const html = await renderApplication(
    (context: BootstrapContext) =>
      bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
    { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
  );
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
  const parts = () =>
    ['node-desc', 'edge-desc', 'aria-live'].map((kind) => document.getElementById(`angular-flow__${kind}-flow`));
  const server = parts();
  const texts = server.map((element) => element?.textContent);
  expect(texts.map((text) => text?.trim().slice(0, 11))).toEqual(['Press enter', 'Press enter', '']);
  const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
  const app = await bootstrapApplication(Page, { providers });
  await app.whenStable();
  expect(parts().every((element, index) => element === server[index])).toBe(true);
  expect(parts().map((element) => element?.textContent)).toEqual(texts);
  for (const spy of reported) expect(spy).not.toHaveBeenCalled();
  app.destroy();
});
