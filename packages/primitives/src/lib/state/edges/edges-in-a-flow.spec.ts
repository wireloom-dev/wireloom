import { Component, ElementRef, HostAttributeToken, Injector, PLATFORM_ID, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EdgesState, FlowMeasurer, NodesState } from '../../contracts';
import { WlFlow } from '../../flow';
import { FlowProvider } from '../../scope/flow-provider';
import { FlowScope } from '../../scope/flow-scope';
import { FakeNodesState, chainEdges, gridNodes, provideFake, render, renderOnServer } from '../../testing-internal';
import { FLOW_OVERRIDES } from '../../tokens';
import { DefaultEdgesState } from './default-edges-state';

const nodes = { provide: NodesState, useClass: FakeNodesState };
const fakes = { provide: FLOW_OVERRIDES, useValue: [nodes] };
const seen = new Map<string, EdgesState>();

@Component({ selector: 'app-probe', template: '{{ edges.ids().join() }}' })
class Probe {
  protected readonly edges = inject(EdgesState);
  constructor() {
    seen.set(inject(new HostAttributeToken('name')), this.edges);
  }
}
const edgesOf = (name: string): EdgesState => {
  const state = seen.get(name);
  if (!state) throw new Error(`No probe "${name}".`);
  return state;
};

describe('the edges of a flow', () => {
  beforeEach(() => {
    seen.clear();
  });

  it('are not the ones of another flow', async () => {
    @Component({
      imports: [Probe, WlFlow],
      template: '<div wlFlow><app-probe name="a" /></div><div wlFlow><app-probe name="b" /></div>',
    })
    class TwoFlows {}
    await render(TwoFlows, [fakes]);
    const edges = chainEdges(gridNodes(3));
    const [a, b] = [edgesOf('a'), edgesOf('b')];
    for (const state of [a, b]) {
      expect(state).toBeInstanceOf(DefaultEdgesState);
      state.connectArray({ value: signal(undefined), initial: signal(edges), write: () => undefined }).sync();
    }
    a.updateEdge('e0', { selected: true });
    a.addEdges({ id: 'new', source: 'n0', target: 'n2' });
    expect([a.ids(), a.selectedIds()]).toEqual([['e0', 'e1', 'new'], ['e0']]);
    expect([b.ids(), b.selectedIds()]).toEqual([['e0', 'e1'], []]);
    expect(b.connections({ nodeId: 'n0' })).toHaveLength(1);
  });

  it('under a provider are gone when the next flow takes over', async () => {
    @Component({
      imports: [FlowProvider, Probe, WlFlow],
      template: `
        <wl-flow-provider [initialEdges]="edges">
          @if (first()) {
            <div wlFlow><app-probe name="first" /></div>
          } @else if (second()) {
            <div wlFlow><app-probe name="second" /></div>
          }
        </wl-flow-provider>
      `,
    })
    class OneAfterTheOther {
      readonly edges = chainEdges(gridNodes(3));
      readonly first = signal(true);
      readonly second = signal(false);
    }
    const { component, fixture } = await render(OneAfterTheOther, [fakes]);
    const first = edgesOf('first');
    first.updateEdge('e0', { selected: true });
    expect(first.ids()).toEqual(['e0', 'e1']);
    component.first.set(false);
    await fixture.whenStable();
    component.second.set(true);
    await fixture.whenStable();
    const second = edgesOf('second');
    expect(second).toBe(first);
    expect([second.ids(), second.selectedIds(), second.list(), second.markers()]).toEqual([[], [], [], []]);
    expect(second.connections({ nodeId: 'n0' })).toEqual([]);
    second.addEdges({ id: 'new', source: 'n0', target: 'n1' });
    expect(second.ids()).toEqual(['new']);
  });
});

describe('on the server', () => {
  it('attach and schedule nothing', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        // The measurer has an effect of its own; see the spec of the scope.
        { provide: FLOW_OVERRIDES, useValue: [nodes, provideFake(FlowMeasurer)] },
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
    expect(scope.injector.get(EdgesState)).toBeInstanceOf(DefaultEdgesState);
    scope.destroy();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('are in the HTML, with their end points, and a broken one does no harm', async () => {
    @Component({ selector: 'app-ends', template: '{{ ends() }}' })
    class Ends {
      private readonly edges = inject(EdgesState);
      protected readonly ends = () =>
        this.edges
          .ids()
          .map((id) => `${id}:${this.edges.endpoints(id)?.sourceX.toString() ?? 'none'}`)
          .join(' ');
    }
    @Component({
      selector: 'app-page',
      imports: [Ends, FlowProvider, WlFlow],
      template: `
        <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
          <div wlFlow><app-ends /></div>
        </wl-flow-provider>
      `,
    })
    class ServerPage {
      readonly nodes = gridNodes(2);
      readonly edges = [...chainEdges(this.nodes), { id: 'broken', source: 'n0', target: 'gone' }];
    }
    expect(await renderOnServer(ServerPage, [fakes])).toContain('e0:50 broken:none');
  });
});
