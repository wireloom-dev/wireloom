// The parts an agent adds, in a real browser: where they lie, what the mouse does over them, and what hydration keeps.
import { Component, ViewEncapsulation, signal } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { Wireloom, provideWireloom } from '@wireloom/core';
import type { Node } from '@wireloom/kernel';
import { withAgentTools } from '@wireloom/primitives/agent-tools';
import { userEvent } from 'vitest/browser';
import { render, testNode } from '../../primitives/src/lib/testing-internal';
import { injectAgentSettings, withAgentSettings, type AgentSettingsRef } from './public-api';

let canvas: AgentSettingsRef;

@Component({ selector: 'app-inside', template: '' })
class Inside {
  constructor() {
    canvas = injectAgentSettings();
  }
}

const providers = [provideWireloom(withAgentTools(), withAgentSettings())];

@Component({
  selector: 'app-root',
  imports: [Inside, Wireloom],
  template: `
    <div style="width: 600px; height: 400px">
      <wire-loom [nodes]="nodes" [(viewport)]="viewport" (paneClick)="clicks.set(clicks() + 1)"
        ><app-inside
      /></wire-loom>
    </div>
  `,
  styleUrl: '../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  readonly nodes: Node[] = [testNode('a', 0, 0), testNode('b', 300, 200)];
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
  readonly clicks = signal(0);
}

const boxOf = (element: Element) => element.getBoundingClientRect();

describe('the parts an agent adds, in a browser', () => {
  it('lie where those of a template would', async () => {
    const { element, fixture } = await render(Page, providers);
    canvas.change({
      backgrounds: [{ bgColor: 'rgb(11, 47, 91)' }],
      minimap: { position: 'top-right', width: 120, height: 80 },
      controls: {},
    });
    await fixture.whenStable();
    const flow = boxOf(element('wire-loom'));
    const background = element('wl-background');
    expect(boxOf(background)).toEqual(flow);
    expect(getComputedStyle(background).backgroundColor).toBe('rgb(11, 47, 91)');
    const minimap = boxOf(element('wl-minimap'));
    expect([flow.right - minimap.right, minimap.top - flow.top]).toEqual([15, 15]);
    expect(minimap.width).toBe(120);
    const controls = boxOf(element('wl-controls'));
    expect([controls.left - flow.left, flow.bottom - controls.bottom]).toEqual([15, 15]);

    // The background is behind the nodes and lets the pointer through to the canvas.
    const node = boxOf(element('.angular-flow__node[data-id="a"]'));
    expect(document.elementFromPoint(node.x + 5, node.y + 5)?.closest('.angular-flow__node')).not.toBeNull();
    expect(document.elementFromPoint(flow.x + 250, flow.y + 100)).toBe(element('.angular-flow__pane'));
  });

  it('work with the mouse, and the canvas still does', async () => {
    const { component, element, fixture } = await render(Page, providers);
    canvas.change({ backgrounds: [{}], minimap: { pannable: true }, controls: {} });
    await fixture.whenStable();
    const pane = element('.angular-flow__pane');
    await userEvent.click(pane, { position: { x: 250, y: 100 } });
    expect(component.clicks()).toBe(1);
    await userEvent.click(element('.angular-flow__controls-zoomin'));
    await vi.waitFor(() => {
      expect(component.viewport().zoom).toBeCloseTo(1.2);
    });
    const { x } = component.viewport();
    await userEvent.dragAndDrop(element('wl-minimap'), element('wl-minimap'), {
      sourcePosition: { x: 100, y: 75 },
      targetPosition: { x: 140, y: 75 },
    });
    await vi.waitFor(() => {
      expect(component.viewport().x).not.toBe(x);
    });
    expect(component.clicks()).toBe(1);
  });
});

describe('hydration of a flow with agent settings', () => {
  it('reports nothing, and parts can be added afterwards', async () => {
    const all = [provideClientHydration(), ...providers];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...all] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const flow = document.querySelector('wire-loom');
    const reported = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    const app = await bootstrapApplication(Page, { providers: all });
    await app.whenStable();
    expect(document.querySelector('[ngh]')).toBeNull();
    expect(document.querySelector('wire-loom')).toBe(flow);
    canvas.change({ options: { forceColorMode: 'dark' }, backgrounds: [{}] });
    await app.whenStable();
    expect(document.querySelectorAll('wl-background')).toHaveLength(1);
    expect(flow?.classList.contains('dark')).toBe(true);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();
    app.destroy();
  });
});
