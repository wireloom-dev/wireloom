import {
  Component,
  ElementRef,
  HostAttributeToken,
  Injector,
  PLATFORM_ID,
  createComponent,
  createEnvironmentInjector,
  inject,
  signal,
  EnvironmentInjector,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LinearIndex } from '@wireloom/kernel';
import { provideWireloom, withSpatialIndex } from '../config';
import { FlowMeasurer, SpatialService, ViewportState } from '../contracts';
import { WlFlow } from '../flow';
import { FlowProvider } from '../scope/flow-provider';
import { FlowScope } from '../scope/flow-scope';
import {
  FakeViewportState,
  RenderCounter,
  chainEdges,
  gridNodes,
  provideFake,
  render,
  renderOnServer,
  testNode,
} from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { SpatialIndexFactory } from '../types';
import { DefaultSpatialService } from './default-spatial-service';
import { CountedIndexes } from './spatial-harness.test-d';

const viewport = { provide: ViewportState, useClass: FakeViewportState };
const fakes = { provide: FLOW_OVERRIDES, useValue: [viewport] };
const everywhere = { x: -1e5, y: -1e5, width: 2e5, height: 2e5 };
const renders = new RenderCounter();
const seen = new Map<string, { spatial: SpatialService; viewport: ViewportState }>();

/** Renders what the service names, as the renderers of the kit do. */
@Component({
  selector: 'app-elements',
  template: `
    {{ renders.count('lists') }}
    @for (id of spatial.visibleNodeIds(); track id) {
      <i>{{ id }}</i>
    }
    @for (id of spatial.visibleEdgeIds(); track id) {
      <b>{{ id }}</b>
    }
  `,
})
class Elements {
  protected readonly renders = renders;
  protected readonly spatial = inject(SpatialService);
  constructor() {
    const name = inject(new HostAttributeToken('name'), { optional: true }) ?? 'flow';
    seen.set(name, { spatial: this.spatial, viewport: inject(ViewportState) });
  }
}
const partsOf = (name = 'flow') => {
  const parts = seen.get(name);
  if (!parts) throw new Error(`No elements "${name}".`);
  return parts;
};

@Component({
  selector: 'app-culled',
  imports: [Elements, FlowProvider, WlFlow],
  template: `
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow [onlyRenderVisibleElements]="culling()"><app-elements /></div>
    </wl-flow-provider>
  `,
})
class Culled {
  readonly culling = signal(true);
  readonly nodes = gridNodes(100);
  readonly edges = chainEdges(this.nodes);
}
const textOf = (host: HTMLElement, selector: string) => [...host.querySelectorAll(selector)].map((e) => e.textContent);

beforeEach(() => {
  seen.clear();
  renders.take();
});

describe('a flow with onlyRenderVisibleElements (US-106-01, US-106-02)', () => {
  it('renders what is in view, and everything without the option', async () => {
    const { host, fixture, component } = await render(Culled, [fakes]);
    expect(textOf(host, 'i')).toHaveLength(36);
    expect(textOf(host, 'b')).not.toContain('e95');
    component.culling.set(false);
    await fixture.whenStable();
    expect(textOf(host, 'i')).toHaveLength(100);
    expect(textOf(host, 'b')).toHaveLength(99);
  });

  it('does not run the template of the lists for a pan that reveals nothing', async () => {
    const { host, fixture } = await render(Culled, [fakes]);
    const before = textOf(host, 'i');
    renders.take();
    for (let step = 0; step < 20; step++) {
      partsOf().viewport.panBy({ x: -2, y: 0 });
      await fixture.whenStable();
    }
    expect(renders.take()).toEqual({});
    expect(textOf(host, 'i')).toEqual(before);
    partsOf().viewport.panBy({ x: -100, y: 0 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ lists: 1 });
    expect(textOf(host, 'i')).not.toEqual(before);
  });
});

describe('nodes that are rendered without an element', () => {
  it('are left out by a filter, which may follow signals and changes no other answer', async () => {
    const { host, fixture, component } = await render(Culled, [fakes]);
    const { spatial } = partsOf();
    const all = textOf(host, 'i');
    const kept = signal(new Set(all.slice(0, 2)));
    spatial.nodeFilter.set((ids) => ids().filter((id) => kept().has(id)));
    await fixture.whenStable();
    expect(textOf(host, 'i')).toEqual(all.slice(0, 2));
    expect(textOf(host, 'b')).not.toEqual([]);
    expect(spatial.nodesIn(everywhere)).toHaveLength(100);
    kept.set(new Set([...all.slice(1, 3), 'n99']));
    await fixture.whenStable();
    expect(textOf(host, 'i')).toEqual(all.slice(1, 3));
    // Without culling it is asked about all of them.
    component.culling.set(false);
    await fixture.whenStable();
    expect(textOf(host, 'i')).toEqual([...all.slice(1, 3), 'n99']);
    spatial.nodeFilter.set((ids) => ids());
    await fixture.whenStable();
    expect(textOf(host, 'i')).toHaveLength(100);
  });
});

describe('the index of a flow', () => {
  it('is not the one of another flow, and is gone when the next flow takes the provider over (US-106-04)', async () => {
    @Component({
      imports: [Elements, FlowProvider, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="nodes">
          @if (first()) {
            <div wlFlow><app-elements name="first" /></div>
          } @else if (second()) {
            <div wlFlow><app-elements name="second" /></div>
          }
        </wl-flow-provider>
        <div wlFlow><app-elements name="other" /></div>
      `,
    })
    class OneAfterTheOther {
      readonly nodes = [testNode('a', 0, 0)];
      readonly first = signal(true);
      readonly second = signal(false);
    }
    const counted = new CountedIndexes();
    const { component, fixture } = await render(OneAfterTheOther, [fakes, counted.provider]);
    const { spatial } = partsOf('first');
    expect(counted.made).toBe(0);
    expect(spatial.nodesIn(everywhere)).toEqual(['a']);
    expect(partsOf('other').spatial.nodesIn(everywhere)).toEqual([]);
    expect(counted.made).toBe(2);
    component.first.set(false);
    await fixture.whenStable();
    component.second.set(true);
    await fixture.whenStable();
    expect(partsOf('second').spatial).toBe(spatial);
    expect(counted.made).toBe(2);
    expect(spatial.nodesIn(everywhere)).toEqual([]);
    expect(counted.made).toBe(3);
  });

  it('comes from the nearest factory: application, route, component, flow (US-106-06)', () => {
    const made: string[] = [];
    const from = (level: string) => {
      const factory: SpatialIndexFactory = () => {
        made.push(level);
        return new LinearIndex();
      };
      return provideWireloom(withSpatialIndex(factory));
    };
    const ask = (parent: Injector): string | undefined => {
      const scope = new FlowScope(parent);
      expect(scope.injector.get(SpatialService).nodesIn(everywhere)).toEqual([]);
      scope.destroy();
      return made.pop();
    };
    TestBed.configureTestingModule({ providers: [from('application')] });
    const application = TestBed.inject(EnvironmentInjector);
    const route = createEnvironmentInjector([from('route')], application);
    @Component({ template: '', providers: [from('component')] })
    class Editor {
      readonly injector = inject(Injector);
    }
    const component = createComponent(Editor, { environmentInjector: route }).instance.injector;
    const flow = Injector.create({
      providers: [{ provide: FLOW_OVERRIDES, useValue: from('flow') }],
      parent: component,
    });
    expect([application, route, component, flow].map(ask)).toEqual(['application', 'route', 'component', 'flow']);
  });
});

describe('on the server (US-106-04)', () => {
  it('attaches and schedules nothing', () => {
    const counted = new CountedIndexes();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        counted.provider,
        // The measurer has an effect of its own; see the spec of the scope.
        { provide: FLOW_OVERRIDES, useValue: [viewport, provideFake(FlowMeasurer)] },
      ],
    });
    vi.stubGlobal('ngServerMode', true);
    const element = new ElementRef(document.createElement('div'));
    const spies = [
      ...(['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const).map((name) =>
        vi.spyOn(globalThis, name),
      ),
      vi.spyOn(EventTarget.prototype, 'addEventListener'),
    ];
    const scope = new FlowScope(TestBed.inject(Injector));
    scope.claim(element);
    scope.start();
    const spatial = scope.injector.get(SpatialService);
    expect(spatial).toBeInstanceOf(DefaultSpatialService);
    expect(spatial.visibleNodeIds()).toEqual([]);
    expect(counted.made).toBe(0);
    scope.destroy();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('puts the elements in view into the HTML', async () => {
    const html = await renderOnServer(Culled, [fakes]);
    expect(html).toContain('<i>n0</i>');
    expect(html).not.toContain('<i>n99</i>');
  });
});
