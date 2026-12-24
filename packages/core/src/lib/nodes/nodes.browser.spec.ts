import { Component, ViewEncapsulation, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Node } from '@wireloom/kernel';
import { WlPortal, injectNodeContext, injectNodeId } from '@wireloom/primitives';
import { userEvent } from 'vitest/browser';
import { gridNodes, render, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { ViewportPortal } from '../portals';
import { WlNodeType } from './index';

/** A real custom node with content in other layers. */
@Component({
  selector: 'app-badge',
  template: '<em>{{ id() }}: {{ node.data()["label"] }}</em>',
})
class Badge {
  protected readonly id = injectNodeId();
  protected readonly node = injectNodeContext();
}

@Component({
  selector: 'app-task',
  imports: [Badge, ViewportPortal, WlPortal],
  template: `
    <app-badge />
    <wl-viewport-portal><app-badge class="front" /></wl-viewport-portal>
    <ng-template wlPortal="root"><app-badge class="root" /></ng-template>
  `,
})
class Task {
  readonly data = input.required<Record<string, unknown>>();
}

@Component({
  selector: 'app-root',
  imports: [Badge, Wireloom, WlNodeType],
  template: `
    <div class="page">
      <wire-loom [(nodes)]="nodes" [nodeTypes]="{ task: Task }" (nodeClick)="clicked.push($event.node.id)">
        <ng-template wlNodeType="note" let-node
          ><b>{{ node.data['label'] }}</b
          ><app-badge
        /></ng-template>
      </wire-loom>
    </div>
  `,
  styles: '.page { width: 900px; height: 500px }',
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Page {
  protected readonly Task = Task;
  readonly clicked: string[] = [];
  readonly nodes = signal<Node[]>([
    testNode('built-in', 0, 0),
    testNode('task', 200, 0, { type: 'task' }),
    testNode('note', 400, 0, { type: 'note' }),
    testNode('group', 0, 200, { type: 'group', class: 'mine', style: 'color: red' }),
    { id: 'unsized', position: { x: 600, y: 0 }, data: { label: 'unsized' } },
  ]);
}

@Component({
  selector: 'app-culled',
  imports: [Wireloom],
  template: `
    <div style="width: 600px; height: 400px">
      <wire-loom [nodes]="nodes" [(viewport)]="viewport" onlyRenderVisibleElements />
    </div>
  `,
  styleUrl: '../../../styles/style.css',
  encapsulation: ViewEncapsulation.None,
})
class Culled {
  readonly nodes: Node[] = [testNode('near', 0, 0), testNode('far', 5000, 0)];
  readonly viewport = signal({ x: 0, y: 0, zoom: 1 });
}

const nodeOf = (id: string) => {
  const node = document.querySelector<HTMLElement>(`[data-id="${id}"]`);
  if (!node) throw new Error(`There is no node ${id}.`);
  return node;
};

describe('the nodes of <wire-loom> in a browser', () => {
  it('are rendered only in view, once they are measured, with onlyRenderVisibleElements', async () => {
    const { component } = await render(Culled);
    const nodes = '.angular-flow__node[data-id]';
    const rendered = () => Array.from(document.querySelectorAll(nodes), (node) => node.getAttribute('data-id'));
    await vi.waitFor(() => {
      expect(rendered()).toEqual(['near']);
    });
    component.viewport.set({ x: -5000, y: 0, zoom: 1 });
    await vi.waitFor(() => {
      expect(rendered()).toEqual(['far']);
    });
  });

  it('are shown when they are measured, at their places and with the look of upstream', async () => {
    const { component, element } = await render(Page);
    await vi.waitFor(() => {
      expect(getComputedStyle(nodeOf('unsized')).visibility).toBe('visible');
    });
    expect(component.nodes().at(-1)?.measured?.width).toBeGreaterThan(0);
    const viewport = element('.angular-flow__viewport').getBoundingClientRect();
    const box = nodeOf('task').getBoundingClientRect();
    expect([box.x - viewport.x, box.y - viewport.y, box.width, box.height]).toEqual([200, 0, 100, 40]);
    expect(getComputedStyle(nodeOf('built-in')).textAlign).toBe('center');
    await userEvent.click(nodeOf('built-in'));
    expect(component.clicked).toEqual(['built-in']);
  });

  it('keep their context in the portals of a custom node, until the node goes', async () => {
    const { component, element, fixture, host } = await render(Page);
    const inside = (selector: string) => host.querySelector(selector)?.textContent.trim();
    expect(element('.angular-flow__viewport-portal').contains(element('.front'))).toBe(true);
    expect(nodeOf('task').contains(element('.root'))).toBe(false);
    expect([inside('.front'), inside('.root')]).toEqual(['task: task', 'task: task']);
    component.nodes.update((nodes) => nodes.map((n) => (n.id === 'task' ? { ...n, data: { label: 'new' } } : n)));
    await fixture.whenStable();
    expect([inside('.front'), inside('.root')]).toEqual(['task: new', 'task: new']);
    component.nodes.update((nodes) => nodes.filter(({ id }) => id !== 'task'));
    await fixture.whenStable();
    expect([inside('.front'), inside('.root')]).toEqual([undefined, undefined]);
  });
});

const providers = [provideClientHydration()];

describe('hydration of nodes', () => {
  it('reports nothing, and keeps every element and its style', async () => {
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const elements = () => [...document.querySelectorAll('app-root, app-root *')];
    const server = elements();
    const looks = () => ['built-in', 'task', 'note', 'group'].map((id) => nodeOf(id).style.cssText);
    const before = looks();
    expect(document.querySelectorAll('.angular-flow__node').length).toBe(5);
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
    expect(looks()).toEqual(before);
    for (const spy of reported) expect(spy).not.toHaveBeenCalled();
    app.destroy();
  });
});

describe('listeners', () => {
  it('are as many for ten thousand nodes as for ten', async () => {
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const listenersFor = async (count: number) => {
      add.mockClear();
      const fixture = TestBed.createComponent(Page);
      fixture.componentInstance.nodes.set(gridNodes(count));
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      const seen = [element.querySelectorAll('.angular-flow__node').length, add.mock.calls.length];
      fixture.destroy();
      return seen;
    };
    const [few, listeners] = await listenersFor(10);
    expect(few).toBe(10);
    expect(listeners).toBeGreaterThan(0);
    expect(await listenersFor(10_000)).toEqual([10_000, listeners]);
  }, 60_000);
});
