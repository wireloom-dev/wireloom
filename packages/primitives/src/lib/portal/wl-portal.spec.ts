import {
  APP_BOOTSTRAP_LISTENER,
  ApplicationRef,
  Component,
  DOCUMENT,
  Directive,
  computed,
  inject,
  input,
  provideEnvironmentInitializer,
  signal,
  type Signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PortalRegistry, type PortalEntry } from '../contracts';
import { injectEdgeContext } from '../edge';
import { WlFlow } from '../flow';
import { injectNodeContext } from '../node';
import { RenderCounter, render, renderOnServer } from '../testing-internal';
import { EDGE_CONTEXT, FLOW_OVERRIDES, NODE_CONTEXT } from '../tokens';
import type { EdgeContext, NodeContext, PortalTarget } from '../types';
import { DefaultPortalRegistry } from './default-portal-registry';
import { WlPortal, WlPortalOutlet } from './index';

/** What `wlNode` does for the content of a node. */
@Directive({
  selector: '[appNode]',
  providers: [
    {
      provide: NODE_CONTEXT,
      useFactory: () => ({ id: inject(NodeStub).appNode }) as Partial<NodeContext> as NodeContext,
    },
  ],
})
class NodeStub {
  readonly appNode = input.required<string>();
}

/** What `wlEdge` does for the content of an edge. */
@Directive({
  selector: '[appEdge]',
  providers: [
    {
      provide: EDGE_CONTEXT,
      useFactory: () => ({ id: inject(EdgeStub).appEdge }) as Partial<EdgeContext> as EdgeContext,
    },
  ],
})
class EdgeStub {
  readonly appEdge = input.required<string>();
}

@Component({ selector: 'app-node-badge', template: 'node {{ id() }}' })
class NodeBadge {
  protected readonly id: Signal<string> = injectNodeContext().id;
}

@Component({ selector: 'app-edge-badge', template: 'edge {{ id() }}' })
class EdgeBadge {
  protected readonly id: Signal<string> = injectEdgeContext().id;
}

@Component({
  selector: 'app-node',
  imports: [NodeBadge, WlPortal],
  template: `
    <button *wlPortal="'root'" type="button" (click)="clicks.set(clicks() + 1)">
      <app-node-badge /> clicked {{ clicks() }}
    </button>
  `,
})
class AppNode {
  protected readonly clicks = signal(0);
}

@Component({
  selector: 'app-edge',
  imports: [EdgeBadge, WlPortal],
  template: `<svg:path d="M0 0L9 9" />
    <ng-template wlPortal="edge-labels"
      ><b><app-edge-badge /></b
    ></ng-template>`,
})
class AppEdge {}

/** Its view is refreshed after the outlets, so its portal comes last. */
@Component({ selector: 'app-late', imports: [WlPortal], template: `<i *wlPortal="'viewport-front'">late</i>` })
class Late {}

@Component({
  selector: 'app-page',
  imports: [AppEdge, AppNode, EdgeStub, Late, NodeStub, WlFlow, WlPortal, WlPortalOutlet],
  template: `
    <div wlFlow>
      <div class="back" wlPortalOutlet="viewport-back"></div>
      <svg>
        @for (id of edges(); track id) {
          <svg:g [appEdge]="id"><app-edge /></svg:g>
        }
      </svg>
      <div class="labels" wlPortalOutlet="edge-labels"></div>
      <div class="nodes">
        @for (id of nodes(); track id) {
          <div [appNode]="id"><app-node /></div>
        }
      </div>
      <div class="front" wlPortalOutlet="viewport-front"></div>
      <div class="root" wlPortalOutlet="root"></div>
      @if (extra()) {
        <i *wlPortal="target()">extra {{ text() }}</i>
      }
      <i *wlPortal="'viewport-front'">static</i>
      <app-late />
    </div>
    <div wlFlow class="other">
      <div class="other-root" wlPortalOutlet="root"></div>
    </div>
  `,
})
class Page {
  readonly nodes = signal(['1', '2']);
  readonly edges = signal(['a', 'b']);
  readonly extra = signal(false);
  readonly text = signal('one');
  readonly target = signal<PortalTarget>('viewport-front');
}

/** The text of what is directly inside a layer. */
const textsIn = (layer: Element) => [...layer.children].map((child) => child.textContent.replace(/\s+/g, ' ').trim());

describe('*wlPortal', () => {
  it('renders in the layer and not in place', async () => {
    const { element } = await render(Page);
    expect(textsIn(element('.root'))).toEqual(['node 1 clicked 0', 'node 2 clicked 0']);
    expect(element('.nodes').textContent.trim()).toBe('');
    expect(element('svg').textContent.trim()).toBe('');
    expect(textsIn(element('.back'))).toEqual([]);
  });

  it('keeps the node or the edge of the place it is written in', async () => {
    const { element } = await render(Page);
    expect(textsIn(element('.labels'))).toEqual(['edge a', 'edge b']);
    expect(textsIn(element('.root'))[1]).toContain('node 2');
  });

  it('makes HTML elements for content written in an SVG edge', async () => {
    const { element } = await render(Page);
    expect(element('.labels b').namespaceURI).toBe('http://www.w3.org/1999/xhtml');
  });

  it('belongs to one flow', async () => {
    const { element } = await render(Page);
    expect(element('.other-root').childElementCount).toBe(0);
  });

  it('orders by registration: a view, then its blocks, then the views inside', async () => {
    @Component({
      imports: [Late, WlFlow, WlPortal, WlPortalOutlet],
      template: `
        <div wlFlow>
          <div class="front" wlPortalOutlet="viewport-front"></div>
          <app-late />
          @if (true) {
            <i *wlPortal="'viewport-front'">block</i>
          }
          <i *wlPortal="'viewport-front'">static</i>
        </div>
      `,
    })
    class Ordered {}
    const { element } = await render(Ordered);
    expect(textsIn(element('.front'))).toEqual(['static', 'block', 'late']);
  });

  it('appends what is declared later and touches no other element', async () => {
    const { component, element, fixture } = await render(Page);
    const before = [...element('.root').children];
    component.nodes.set(['0', '1', '2']);
    component.extra.set(true);
    await fixture.whenStable();
    expect(textsIn(element('.root'))).toEqual(['node 1 clicked 0', 'node 2 clicked 0', 'node 0 clicked 0']);
    expect([...element('.root').children].slice(0, 2)).toEqual(before);
    expect(textsIn(element('.front'))).toEqual(['static', 'late', 'extra one']);
  });

  it('removes its content in the change detection pass that destroys the declaring view', async () => {
    const { component, element } = await render(Page);
    const [, second] = element('.root').children;
    component.nodes.set(['2']);
    component.edges.set([]);
    TestBed.inject(ApplicationRef).tick();
    expect([...element('.root').children]).toEqual([second]);
    expect(element('.labels').childElementCount).toBe(0);
  });

  it('follows the signals and the events of the component that declares it', async () => {
    const { component, element, fixture } = await render(Page);
    component.extra.set(true);
    await fixture.whenStable();
    component.text.set('two');
    element('.root button').click();
    await fixture.whenStable();
    expect(textsIn(element('.front'))).toContain('extra two');
    expect(textsIn(element('.root'))).toEqual(['node 1 clicked 1', 'node 2 clicked 0']);
  });

  it('changes the layer', async () => {
    const { component, element, fixture } = await render(Page);
    component.extra.set(true);
    await fixture.whenStable();
    component.target.set('viewport-back');
    await fixture.whenStable();
    expect(textsIn(element('.back'))).toEqual(['extra one']);
    expect(textsIn(element('.front'))).toEqual(['static', 'late']);
  });

  it('is in the server HTML, in its layer, and uses nothing of the browser', async () => {
    const html = await renderOnServer(Page);
    const server = new DOMParser().parseFromString(html, 'text/html');
    const layer = (name: string) => textsIn(server.querySelector(`.${name}`) ?? server.body);
    expect(layer('labels')).toEqual(['edge a', 'edge b']);
    expect(layer('root')).toEqual(['node 1 clicked 0', 'node 2 clicked 0']);
    expect(layer('front')).toEqual(['static', 'late']);
  });

  it('puts the script that records events in one hidden element on the server, whatever the number of portals', async () => {
    let inBody: string[] = [];
    // `@angular/build` writes it in front of the application, where it shifts the paths that hydration follows.
    const scriptInFront = provideEnvironmentInitializer(() => {
      const document = inject(DOCUMENT);
      const script = document.createElement('script');
      script.id = 'ng-event-dispatch-contract';
      document.body.insertBefore(script, document.body.firstChild);
    });
    // After the first render. Later Angular removes the script, because this page has no event to replay.
    const rendered = {
      provide: APP_BOOTSTRAP_LISTENER,
      multi: true,
      useFactory: () => {
        const { body } = inject(DOCUMENT);
        return () => {
          inBody = Array.from(body.children, ({ outerHTML, localName }) =>
            localName === 'app-page' ? localName : outerHTML,
          );
        };
      },
    };
    await renderOnServer(Page, [scriptInFront, rendered]);
    expect(inBody).toEqual(['<div hidden=""><script id="ng-event-dispatch-contract"></script></div>', 'app-page']);
  });
});

describe('1000 portals', () => {
  /** Counts the entries an outlet is handed: each list it reads is as long as the layer. */
  let handed = 0;
  class CountingRegistry extends DefaultPortalRegistry {
    override entries(target: PortalTarget): Signal<readonly PortalEntry[]> {
      const entries = super.entries(target);
      return computed(() => {
        handed += entries().length;
        return entries();
      });
    }
  }

  @Component({
    imports: [WlFlow, WlPortal, WlPortalOutlet],
    template: `
      <div wlFlow>
        <div class="labels" wlPortalOutlet="edge-labels"></div>
        @for (id of ids(); track id) {
          <b *wlPortal="'edge-labels'">{{ renders.count('label') }}{{ id }}</b>
        }
      </div>
    `,
  })
  class Labels {
    readonly ids = signal<readonly number[]>([]);
    protected readonly renders = counter;
  }
  const counter = new RenderCounter();
  const counted = [{ provide: FLOW_OVERRIDES, useValue: [{ provide: PortalRegistry, useClass: CountingRegistry }] }];

  it('register, change and go without quadratic work', async () => {
    const { component, element, fixture } = await render(Labels, counted);
    const all = Array.from({ length: 1000 }, (_, index) => index);
    handed = 0;
    counter.take();

    component.ids.set(all);
    await fixture.whenStable();
    expect(element('.labels').childElementCount).toBe(1000);
    expect(handed).toBeLessThanOrEqual(2000);
    expect(counter.take()).toEqual({ label: 1000 });

    handed = 0;
    component.ids.set([...all, 1000]);
    await fixture.whenStable();
    expect(handed).toBeLessThanOrEqual(2002);
    // The layer is refreshed as a whole, once.
    expect(counter.take()).toEqual({ label: 1001 });

    handed = 0;
    component.ids.set([]);
    await fixture.whenStable();
    expect(element('.labels').childElementCount).toBe(0);
    expect(handed).toBe(0);
  });
});
