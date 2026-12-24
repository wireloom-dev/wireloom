// Handles in a real browser: where edges end while handles come, go and move, and what a race with the first
// measurement leaves behind.
import { Component, Directive, ViewEncapsulation, computed, inject, input, signal, viewChild } from '@angular/core';
import { bootstrapApplication, provideClientHydration, type BootstrapContext } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import type { Edge, Node, NodeChangeset } from '@wireloom/kernel';
import { NodesState, injectUpdateNodeInternals } from '@wireloom/primitives';
import { render, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { Handle } from './index';

/** The stylesheets in the order an application loads them. */
@Component({
  selector: 'app-styles',
  template: '',
  styleUrls: ['../../../../primitives/styles/primitives.css', '../../../styles/style.css'],
  encapsulation: ViewEncapsulation.None,
})
class Styles {}

const frames = async (count: number) => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
};

const query = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Nothing matches "${selector}".`);
  return found;
};

/** The centre of an element in the coordinates of the flow, whose viewport does not move here. */
function centre(selector: string): [number, number] {
  const corner = query('.angular-flow__viewport').getBoundingClientRect();
  const { x, y, width, height } = query(selector).getBoundingClientRect();
  return [x + width / 2 - corner.x, y + height / 2 - corner.y];
}

/** Where the line of an edge starts and ends. */
function ends(id: string): { readonly from: [number, number]; readonly to: [number, number] } {
  const path = query(`.angular-flow__edge[data-id="${id}"] .angular-flow__edge-path`) as Element as SVGPathElement;
  const [from, to] = [path.getPointAtLength(0), path.getPointAtLength(path.getTotalLength())];
  return { from: [from.x, from.y], to: [to.x, to.y] };
}

const isNear = (a: readonly number[], b: readonly number[], distance: number) =>
  a.every((value, index) => Math.abs(value - (b[index] ?? NaN)) <= distance);

describe('the built-in nodes', () => {
  @Component({
    imports: [Styles, Wireloom],
    template: `<app-styles />
      <div style="width: 600px; height: 400px"><wire-loom [(nodes)]="nodes" [edges]="edges" /></div>`,
  })
  class Page {
    readonly nodes = signal<Node[]>([
      { id: 'a', position: { x: 20, y: 20 }, data: { label: 'a' } },
      { id: 'b', position: { x: 200, y: 200 }, data: { label: 'b' } },
    ]);
    protected readonly edges: Edge[] = [{ id: 'e', source: 'a', target: 'b' }];
  }

  it('have edges that start and end at the outer sides of their handles', async () => {
    const { component, fixture } = await render(Page);
    await expect.poll(() => document.querySelector('[data-id="e"] .angular-flow__edge-path')).not.toBeNull();
    const [source, target] = ['.source[data-nodeid="a"]', '.target[data-nodeid="b"]'].map((selector) =>
      query(selector).getBoundingClientRect(),
    ) as [DOMRect, DOMRect];
    const corner = query('.angular-flow__viewport').getBoundingClientRect();
    expect(isNear(ends('e').from, [centre('.source[data-nodeid="a"]')[0], source.bottom - corner.y], 0.5)).toBe(true);
    expect(isNear(ends('e').to, [centre('.target[data-nodeid="b"]')[0], target.top - corner.y], 0.5)).toBe(true);

    component.nodes.update((nodes) => nodes.map((node) => ({ ...node, sourcePosition: 'right' })));
    await fixture.whenStable();
    await expect
      .poll(() => {
        const { right } = query('.source[data-nodeid="a"]').getBoundingClientRect();
        return isNear(ends('e').from, [right - corner.x, centre('.source[data-nodeid="a"]')[1]], 0.5);
      })
      .toBe(true);
  });
});

/** Ports that the page adds, removes and moves, as in the upstream example MovingHandles. */
const ports = signal<readonly string[]>(['a', 'b']);
const apart = signal(false);

@Component({
  selector: 'app-moving',
  imports: [Handle],
  template: `
    <div class="ports">
      @for (port of ports(); track port) {
        <wl-handle type="target" position="left" [id]="port" [class.apart]="apart()" />
      }
    </div>
    <div class="body">moving handles<wl-handle type="source" position="right" /></div>
  `,
})
class Moving {
  protected readonly ports = ports;
  protected readonly apart = apart;
}

/** The handle of the upstream example DetachedHandle: what can be grabbed is a button beside it. */
@Component({
  selector: 'app-detached',
  imports: [Handle],
  template: `
    <wl-handle type="target" position="left" />
    <div>Custom node</div>
    <wl-handle type="source" position="right"><button class="detached">+</button></wl-handle>
  `,
})
class Detached {
  readonly data = input<object>();
}

@Directive({ selector: '[appUpdate]', exportAs: 'appUpdate' })
class Update {
  readonly nodes = inject(NodesState);
  readonly internals = injectUpdateNodeInternals();
}

describe('handles of custom nodes', () => {
  @Component({
    imports: [Styles, Update, Wireloom],
    template: `
      <app-styles />
      <div style="width: 600px; height: 400px">
        <wire-loom [(nodes)]="nodes" [edges]="edges" [nodeTypes]="types"><i appUpdate></i></wire-loom>
      </div>
    `,
    styles: `
      app-moving {
        display: block;
        width: 120px;
      }
      .ports {
        position: absolute;
        inset: 0 auto 0 0;
        display: flex;
        flex-direction: column;
        justify-content: space-around;
      }
      .ports .angular-flow__handle {
        position: relative;
        top: 0;
        transform: translate(-50%, 0);
      }
      .ports .apart {
        transform: translate(-20px, 0);
      }
      .detached {
        position: absolute;
        left: 16px;
        width: 32px;
        height: 32px;
      }
    `,
    encapsulation: ViewEncapsulation.None,
  })
  class Page {
    protected readonly types = { moving: Moving, detached: Detached };
    readonly nodes = signal<Node[]>([
      { id: 'in', type: 'detached', position: { x: 10, y: 10 }, data: {} },
      { id: 'm', type: 'moving', position: { x: 300, y: 100 }, data: {} },
      { id: 'n', type: 'moving', position: { x: 300, y: 250 }, data: {} },
    ]);
    protected readonly edges: Edge[] = ['a', 'b', 'c'].map((port) => ({
      id: port,
      source: 'in',
      target: 'm',
      targetHandle: port,
      type: 'straight',
    }));
    readonly update = viewChild.required(Update);
  }

  const handleOf = (port: string) => `[data-nodeid="m"][data-handleid="${port}"]`;
  /** The handle is 8 pixels wide with its border, and an edge ends at its outer side. */
  const isAttached = (port: string) => isNear(ends(port).to, centre(handleOf(port)), 4.5);
  const drawn = () =>
    Array.from(document.querySelectorAll('.angular-flow__edge'), (edge) => edge.getAttribute('data-id'));

  async function page() {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    ports.set(['a', 'b']);
    apart.set(false);
    const rendered = await render(Page);
    await expect.poll(drawn).toEqual(['a', 'b']);
    warn.mockRestore();
    const { nodes } = rendered.component.update();
    await frames(3);
    const measured: string[] = [];
    const measure = nodes.setMeasurements.bind(nodes);
    vi.spyOn(nodes, 'setMeasurements').mockImplementation((measurements) => {
      measured.push(...measurements.map(({ id }) => id));
      measure(measurements);
    });
    return { ...rendered, measured };
  }

  it('keep their edges when others come and go, without a call', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { fixture } = await page();
    expect([isAttached('a'), isAttached('b')]).toEqual([true, true]);
    ports.set(['a', 'c', 'b']);
    await fixture.whenStable();
    await expect.poll(drawn).toEqual(['a', 'b', 'c']);
    expect(['a', 'b', 'c'].map(isAttached)).toEqual([true, true, true]);
    ports.set(['c', 'a']);
    await fixture.whenStable();
    // The edge of the handle that went is not drawn any more, not even for one frame.
    expect(drawn()).toEqual(['a', 'c']);
    await expect.poll(() => ['a', 'c'].map(isAttached)).toEqual([true, true]);
    warn.mockRestore();
  });

  it('follow a stylesheet when they are asked to, and only their node is measured', async () => {
    const { component, fixture, measured } = await page();
    apart.set(true);
    await fixture.whenStable();
    await frames(2);
    expect([isAttached('a'), measured]).toEqual([false, []]);
    component.update().internals('m');
    await expect.poll(() => isAttached('a') && isAttached('b')).toBe(true);
    expect(measured).toEqual(['m']);
  });

  it('are the handle everywhere inside, and edges start at the handle and not at what sticks out of it', async () => {
    await page();
    expect(isNear(ends('a').from, centre('.source[data-nodeid="in"]'), 4.5)).toBe(true);
    const button = query('.detached');
    expect(button.closest('wl-handle')).toBe(query('.source[data-nodeid="in"]'));
    expect(getComputedStyle(button).pointerEvents).toBe('all');
  });
});

describe('nodes that are replaced while they are measured', () => {
  @Component({ selector: 'app-status', template: '{{ status() }}' })
  class Status {
    private readonly nodes = inject(NodesState);
    protected readonly status = computed(() => {
      const nodes = this.nodes.ids().flatMap((id) => this.nodes.internalNode(id) ?? []);
      const measured = nodes.filter((node) => node.measured.width && node.measured.height).length;
      const ready = nodes.filter((node) => node.internals.handleBounds).length;
      return `${measured.toString()} measured, ${ready.toString()} ready`;
    });
  }

  /** The upstream page `examples/measurement-race`. */
  @Component({
    imports: [Status, Styles, Wireloom],
    template: `
      <app-styles />
      <div style="width: 600px; height: 400px">
        <wire-loom controlled [nodes]="nodes()" [edges]="edges" (nodeChanges)="changed($event)"
          ><app-status
        /></wire-loom>
      </div>
    `,
  })
  class Page {
    protected readonly edges: Edge[] = [{ id: 'a-b', source: 'a', target: 'b' }];
    readonly nodes = signal<Node[]>([]);
    races = 0;
    private stale: Node[] = [];
    private pending = false;

    load(explicit: boolean): void {
      this.stale = ['a', 'b'].map((id, index) => ({
        id,
        data: { label: id.toUpperCase() },
        position: { x: 100 + index * 250, y: 100 + index * 150 },
        style: { width: 200, height: 40 },
        ...(explicit && { width: 200, height: 40 }),
      }));
      this.pending = true;
      this.nodes.set(this.stale);
    }

    /** The first sizes arrive: the application writes the nodes it had before, without them, and forgets the change. */
    protected changed(changes: NodeChangeset): void {
      if (this.pending && changes.getByType('dimensions').length > 0) {
        this.pending = false;
        this.races += 1;
        this.nodes.set(this.stale.map((node) => ({ ...node })));
        return;
      }
      this.nodes.update((nodes) => changes.applyTo(nodes));
    }
  }

  const withoutMeasured = (node: Node): Node => {
    const { measured, ...rest } = node;
    return measured ? rest : node;
  };
  const status = () => query('app-status').textContent;
  const paths = () =>
    Array.from(document.querySelectorAll('.angular-flow__edge-path'), (path) => path.getBoundingClientRect().width > 0);

  it.each([false, true])('recover their handles, with explicit dimensions: %s', async (explicit) => {
    const errors: unknown[] = [];
    const listen = (event: ErrorEvent) => errors.push(event.message);
    window.addEventListener('error', listen);
    const { component } = await render(Page);
    const isReady = async () => {
      await expect.poll(status).toBe('2 measured, 2 ready');
      await expect.poll(paths).toEqual([true]);
    };

    component.load(explicit);
    await expect.poll(() => component.races).toBe(1);
    await isReady();
    // Upstream races once more here. In this library a measurement belongs to the id, so these are measured already.
    component.load(explicit);
    await isReady();

    component.nodes.update((nodes) => nodes.map(withoutMeasured));
    await isReady();

    const toggle = () => {
      component.nodes.update((nodes) => nodes.map((node) => ({ ...node, hidden: !node.hidden })));
    };
    toggle();
    await expect.poll(() => document.querySelectorAll('.angular-flow__node').length).toBe(0);
    // Upstream also expects no edge path here. That waits for plan/icr/WP-125-edges-of-hidden-nodes.md.
    toggle();
    await expect.poll(() => document.querySelectorAll('.angular-flow__node').length).toBe(2);
    await isReady();
    await frames(2);
    window.removeEventListener('error', listen);
    expect(errors).toEqual([]);
  });
});

describe('declared handles', () => {
  @Component({
    selector: 'app-root',
    imports: [Styles, Wireloom],
    template: `
      <app-styles />
      <wire-loom
        style="display: block; width: 600px; height: 400px"
        width="600"
        height="400"
        [nodes]="nodes"
        [edges]="edges"
      />
    `,
  })
  class Page {
    // Where the stylesheet of the kit puts the handles in the border box of a node: 8 pixels, on the padding edge.
    protected readonly nodes: Node[] = [
      testNode('a', 0, 0, { handles: [{ type: 'source', position: 'bottom', x: 46, y: 35, width: 8, height: 8 }] }),
      testNode('b', 200, 200, { handles: [{ type: 'target', position: 'top', x: 46, y: -3, width: 8, height: 8 }] }),
    ];
    protected readonly edges: Edge[] = [{ id: 'e', source: 'a', target: 'b' }];
  }

  it('draw the edge on the server, and nothing jumps when the measured ones take over', async () => {
    const providers = [provideClientHydration()];
    const html = await renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(Page, { providers: [provideServerRendering(), ...providers] }, context),
      { document: '<html><head></head><body><app-root></app-root></body></html>', url: '/' },
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const line = '.angular-flow__edge-path';
    const sent = parsed.querySelector(line)?.getAttribute('d');
    expect(sent).toMatch(/^M ?50,43/);
    document.body.replaceChildren(...[...parsed.body.childNodes].map((node) => document.importNode(node, true)));
    const [path, handles] = [query(line), [...document.querySelectorAll('wl-handle')]];
    const lines = new Set<string | null>();
    // Hydration writes the same line once more.
    const observer = new MutationObserver(() => lines.add(path.getAttribute('d')));
    observer.observe(path, { attributes: true, attributeFilter: ['d'] });
    const app = await bootstrapApplication(Page, { providers });
    await app.whenStable();
    await frames(4);
    expect(query(line)).toBe(path);
    expect([...document.querySelectorAll('wl-handle')]).toEqual(handles);
    observer.disconnect();
    expect([...lines.add(path.getAttribute('d'))]).toEqual([sent]);
    app.destroy();
  });
});
