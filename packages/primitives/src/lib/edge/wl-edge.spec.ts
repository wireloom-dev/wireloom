import { TestBed } from '@angular/core/testing';
import { Component, Directive, ElementRef, computed, inject, signal } from '@angular/core';
import { Position, edgePaths, getBezierPath, getStraightPath, type Edge, type EdgePathFn } from '@wireloom/kernel';
import { provideEdgeBehavior, provideWireloom, withEdgePaths } from '../config';
import { DirectiveSources, EdgesState, ElementRegistry, NodesState } from '../contracts';
import { WlFlow } from '../flow';
import { FlowProvider } from '../scope/flow-provider';
import { RenderCounter, fake, render, renderOnServer, testNode } from '../testing-internal';
import { FLOW_OVERRIDES } from '../tokens';
import type { EdgeDirectiveInputs } from '../types';
import { WlEdge, WlEdgeLayer, WlEdgeView, injectEdgeContext } from './index';

const nodes = [testNode('a', 0, 0), testNode('b', 200, 100), testNode('c', 0, 300)];
const ends = {
  sourceX: 50,
  sourceY: 40,
  targetX: 250,
  targetY: 100,
  sourcePosition: Position.Bottom,
  targetPosition: Position.Top,
};
const links: Edge[] = [
  { id: 'ab', source: 'a', target: 'b' },
  { id: 'bc', source: 'b', target: 'c' },
];
const renders = new RenderCounter();

/** An edge of the state, as the kit shows one. */
@Directive({
  selector: '[appLink]',
  hostDirectives: [{ directive: WlEdgeView, inputs: ['id'] }],
})
class Link {}

@Component({
  selector: 'g[appLine]',
  hostDirectives: [{ directive: WlEdgeView, inputs: ['id'] }],
  template: `<svg:path [attr.d]="edge.path()" />
    {{ count() }}`,
})
class Line {
  protected readonly edge = inject(WlEdgeView);
  protected readonly count = () => renders.count(this.edge.id());
}

let state: { edges: EdgesState; nodes: NodesState; elements: ElementRegistry };
@Directive({ selector: '[appState]' })
class State {
  constructor() {
    state = { edges: inject(EdgesState), nodes: inject(NodesState), elements: inject(ElementRegistry) };
  }
}

@Component({
  selector: 'app-page',
  imports: [FlowProvider, Line, State, WlEdgeLayer, WlFlow],
  template: `
    <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
      <div wlFlow>
        <svg wlEdgeLayer appState>
          @for (id of ids(); track id) {
            <g appLine [id]="id"></g>
          }
        </svg>
      </div>
    </wl-flow-provider>
  `,
})
class Page {
  readonly nodes = nodes;
  readonly edges = links;
  readonly ids = signal(['ab']);
}

const line = ({ host }: { host: HTMLElement }) => host.querySelector('path')?.getAttribute('d');

describe('wlEdgeView', () => {
  it('has the path of its type, which follows its two nodes', async () => {
    const page = await render(Page);
    expect(line(page)).toBe(getBezierPath(ends)[0]);
    state.nodes.updateNode('b', { position: { x: 300, y: 200 } });
    await page.fixture.whenStable();
    expect(line(page)).toBe(getBezierPath({ ...ends, targetX: 350, targetY: 200 })[0]);
    state.edges.updateEdge('ab', { type: 'straight' });
    await page.fixture.whenStable();
    expect(line(page)).toBe(getStraightPath({ ...ends, targetX: 350, targetY: 200 })[0]);
    state.edges.updateEdge('ab', { type: 'default', pathOptions: { curvature: 1 } });
    await page.fixture.whenStable();
    expect(line(page)).toBe(getBezierPath({ ...ends, targetX: 350, targetY: 200, curvature: 1 })[0]);
  });

  it('runs again only for its own nodes and its own fields', async () => {
    const page = await render(Page);
    page.component.ids.set(['ab', 'bc']);
    await page.fixture.whenStable();
    renders.take();
    state.nodes.updateNode('c', { position: { x: 0, y: 400 } });
    await page.fixture.whenStable();
    expect(renders.take()).toEqual({ bc: 1 });
    state.nodes.updateNode('b', { position: { x: 210, y: 100 } });
    await page.fixture.whenStable();
    expect(renders.take()).toEqual({ ab: 1, bc: 1 });
    state.edges.updateEdge('ab', { selected: true });
    await page.fixture.whenStable();
    expect(renders.take()).toEqual({});
  });

  it('is empty until both nodes are known', async () => {
    const page = await render(Page);
    state.nodes.setNodes([]);
    await page.fixture.whenStable();
    expect(line(page)).toBe('');
  });

  it('is in the server HTML with the same path', async () => {
    expect(await renderOnServer(Page)).toContain(`<path d="${getBezierPath(ends)[0]}">`);
  });

  it('is the edge for a pointer until it is destroyed', async () => {
    const page = await render(Page);
    expect(state.elements.elementOf('edge', 'ab')).toBe(page.element('g'));
    const target = state.elements.resolve([page.element('path'), page.element('g')], page.host);
    expect(target).toMatchObject({ part: { kind: 'edge', id: 'ab' }, owner: { kind: 'edge', id: 'ab' }, noPan: true });
    page.component.ids.set([]);
    await page.fixture.whenStable();
    expect(state.elements.elementOf('edge', 'ab')).toBeNull();
  });

  it('defines an edge from its inputs and writes the selection back', async () => {
    @Component({
      imports: [WlEdge, WlFlow],
      template: `
        <svg wlFlow>
          <g wlEdge id="e" source="a" target="b" [(selected)]="selected" animated zIndex="2" #edge="wlEdge">
            <text [attr.x]="edge.labelPosition().x">{{ edge.endpoints() === undefined }}{{ edge.path() }}</text>
          </g>
        </svg>
      `,
    })
    class Declared {
      readonly selected = signal(false);
    }
    const defined: EdgeDirectiveInputs[] = [];
    const sources = fake(DirectiveSources, { defineEdge: (edge) => defined.push(edge) });
    const { component, element } = await render(Declared, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: DirectiveSources, useValue: sources }] },
    ]);
    const [edge] = defined;
    expect([edge?.id(), edge?.source(), edge?.target(), edge?.animated(), edge?.zIndex()]).toEqual([
      'e',
      'a',
      'b',
      true,
      2,
    ]);
    edge?.selected.set(true);
    expect(component.selected()).toBe(true);
    expect(element('text').textContent).toBe('true');
    expect(element('text').getAttribute('x')).toBe('0');
  });
});

describe('an edge of the flow and an edge of the template', () => {
  @Component({ selector: 'g[appAround]', template: '{{ view.id() }} {{ context.source() }}' })
  class Around {
    readonly view = inject(WlEdgeView);
    readonly context = injectEdgeContext();
  }

  @Component({
    imports: [Around, FlowProvider, State, WlEdge, WlEdgeLayer, WlEdgeView, WlFlow],
    template: `
      <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
        <div wlFlow (flowError)="errors.push($event.code)">
          <svg wlEdgeLayer appState>
            @for (id of ids(); track id) {
              <g wlEdgeView class="shown" [id]="id"><g appAround></g></g>
            }
            <g wlEdge class="own" id="own" source="a" target="c"><g appAround></g></g>
          </svg>
        </div>
      </wl-flow-provider>
    `,
  })
  class Both {
    readonly nodes = nodes;
    readonly edges = links;
    readonly ids = signal(['ab']);
    readonly errors: string[] = [];
  }

  it('are both in the flow once: the view defines nothing, and ends quietly', async () => {
    const { component, element, fixture, host } = await render(Both);
    expect(state.edges.ids()).toEqual(['ab', 'bc', 'own']);
    expect(state.edges.edge('ab')).toBe(links[0]);
    expect([element('.shown').textContent, element('.own').textContent]).toEqual(['ab a', 'own a']);
    expect(element('.shown').classList).toContain('wl-edge');
    expect(element('.own').classList).toContain('wl-edge');
    state.edges.setEdges((edges) => edges.filter(({ id }) => id !== 'ab'));
    await fixture.whenStable();
    component.ids.set([]);
    await fixture.whenStable();
    expect(host.querySelector('.shown')).toBeNull();
    expect(state.edges.ids()).toEqual(['bc', 'own']);
    expect(component.errors).toEqual([]);
  });
});

describe('a type that is a path function', () => {
  const at =
    (name: string): EdgePathFn =>
    () => [name, 7, 8, 0, 0];

  it('has the same name for every built-in one', async () => {
    const page = await render(Page);
    for (const [type, path] of Object.entries(edgePaths)) {
      state.edges.updateEdge('ab', { type });
      await page.fixture.whenStable();
      expect(line(page)).toBe(path(ends)[0]);
    }
  });

  it('can be registered for the application and for a component, and the nearer one wins', async () => {
    @Component({
      selector: 'app-near',
      imports: [Page],
      providers: provideWireloom(withEdgePaths({ near: at('near'), both: at('component') })),
      template: '<app-page />',
    })
    class Near {}
    const page = await render(Near, [provideWireloom(withEdgePaths({ far: at('far'), both: at('application') }))]);
    for (const [type, path] of [
      ['near', 'near'],
      ['far', 'far'],
      ['both', 'component'],
      ['nobody', getBezierPath(ends)[0]],
      ['toString', getBezierPath(ends)[0]],
    ] as const) {
      state.edges.updateEdge('ab', { type });
      await page.fixture.whenStable();
      expect(line(page)).toBe(path);
    }
  });
});

describe('injectEdgeContext', () => {
  let seen: Record<string, unknown>[] = [];
  @Component({
    selector: 'g[appData]',
    template: `{{ edge.data()?.['title'] }}{{ renders.count('data') }}`,
  })
  class Data {
    protected readonly renders = renders;
    readonly edge = injectEdgeContext<Edge<{ title: string }>>();
    constructor() {
      seen.push(this.edge);
    }
  }

  @Component({
    selector: 'app-context',
    imports: [Data, FlowProvider, Link, State, WlFlow],
    template: `
      <wl-flow-provider [initialNodes]="nodes" [initialEdges]="edges">
        <svg wlFlow appState id="flow">
          @if (shown()) {
            <g appLink [id]="id()"><g appData></g></g>
          }
        </svg>
      </wl-flow-provider>
    `,
  })
  class ContextPage {
    readonly nodes = nodes;
    readonly edges: Edge[] = [
      {
        ...links[0],
        id: 'ab',
        source: 'a',
        target: 'b',
        data: { title: 'yes' },
        label: 'text',
        labelBgPadding: [1, 2],
        style: { stroke: 'red' },
        markerStart: 'mine',
        markerEnd: { type: 'arrow' },
        interactionWidth: 5,
      },
      { id: 'bc', source: 'b', target: 'c', type: 'step', selected: true, animated: true, selectable: false },
    ];
    readonly id = signal('ab');
    readonly shown = signal(true);
  }
  const read = (name: string) => (seen.at(-1)?.[name] as (() => unknown) | undefined)?.();

  beforeEach(() => {
    seen = [];
  });

  it('has every property, with the defaults of upstream', async () => {
    const { component, fixture } = await render(ContextPage);
    const values = () =>
      Object.fromEntries(
        ['id', 'type', 'source', 'target', 'selected', 'animated', 'selectable', 'deletable', 'sourceX', 'targetY']
          .concat(['sourcePosition', 'label', 'labelBgPadding', 'style', 'markerStart', 'markerEnd'])
          .concat(['interactionWidth', 'data', 'pathOptions', 'sourceHandleId'])
          .map((name) => [name, read(name)]),
      );
    expect(values()).toEqual({
      id: 'ab',
      type: 'default',
      source: 'a',
      target: 'b',
      selected: false,
      animated: false,
      selectable: true,
      deletable: true,
      sourceX: 50,
      targetY: 100,
      sourcePosition: 'bottom',
      label: 'text',
      labelBgPadding: [1, 2],
      style: { stroke: 'red' },
      markerStart: "url('#mine')",
      markerEnd: "url('#flow__type=arrow')",
      interactionWidth: 5,
      data: { title: 'yes' },
      pathOptions: undefined,
      sourceHandleId: undefined,
    });
    component.id.set('bc');
    await fixture.whenStable();
    expect(values()).toMatchObject({
      id: 'bc',
      type: 'step',
      selected: true,
      animated: true,
      selectable: false,
      markerEnd: undefined,
    });
  });

  it('has where it starts and ends in one signal, as the path functions take it', async () => {
    const { component, fixture } = await render(ContextPage);
    const fields = ['sourceX', 'sourceY', 'sourcePosition', 'targetX', 'targetY', 'targetPosition'];
    const ends = () => Object.fromEntries(fields.map((name) => [name, read(name)]));
    expect(read('endpoints')).toEqual(ends());
    const first = ends();
    component.id.set('bc');
    await fixture.whenStable();
    expect(read('endpoints')).toEqual(ends());
    expect(ends()).not.toEqual(first);
  });

  it('does not run a view that reads only the data when a node moves', async () => {
    const { fixture, host } = await render(ContextPage);
    expect(host.textContent.trim()).toBe('yes');
    renders.take();
    state.nodes.updateNode('a', { position: { x: 5, y: 5 } });
    await fixture.whenStable();
    expect(read('sourceX')).toBe(55);
    expect(renders.take()).toEqual({});
    state.edges.updateEdgeData('ab', { title: 'no' });
    await fixture.whenStable();
    expect(host.textContent.trim()).toBe('no');
    expect(renders.take()).toEqual({ data: 1 });
  });

  it('makes one signal per property and keeps the last values of an edge that is gone', async () => {
    const { component, fixture } = await render(ContextPage);
    expect(seen.at(-1)?.['data']).toBe(seen.at(-1)?.['data']);
    expect([read('sourceX'), read('data')]).toEqual([50, { title: 'yes' }]);
    state.edges.setEdges([]);
    expect([read('sourceX'), read('data'), read('id')]).toEqual([50, { title: 'yes' }, 'ab']);
    component.shown.set(false);
    await fixture.whenStable();
  });

  it('starts at 0 while the edge is unknown', async () => {
    @Component({ imports: [Data, Link, WlFlow], template: '<svg wlFlow><g appLink id="x"><g appData></g></g></svg>' })
    class Unknown {}
    await render(Unknown);
    expect(['id', 'source', 'type', 'sourceX', 'targetPosition'].map(read)).toEqual(['x', '', 'default', 0, 'top']);
  });

  it('is nothing outside an edge, also in a flow inside an edge', async () => {
    @Component({ imports: [Data], template: '<svg><g appData></g></svg>' })
    class Outside {}
    await expect(render(Outside)).rejects.toThrow('must be used inside an edge');
    @Component({
      imports: [Data, Link, WlFlow],
      template: '<div wlFlow><div appLink id="x"><div wlFlow><svg><g appData></g></svg></div></div></div>',
    })
    class Nested {}
    TestBed.resetTestingModule();
    await expect(render(Nested)).rejects.toThrow('must be used inside an edge');
  });
});

describe('provideEdgeBehavior', () => {
  it('runs in the injection context of each edge, and ends with it', async () => {
    const log: string[] = [];
    const behavior = () => {
      const context = injectEdgeContext();
      const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
      const source = computed(() => `${element.localName} ${context.source()}`);
      queueMicrotask(() => log.push(source()));
    };
    const page = await render(Page, [provideEdgeBehavior(behavior)]);
    expect(log).toEqual(['g a']);
    page.component.ids.set([]);
    await page.fixture.whenStable();
    expect(log).toHaveLength(1);
  });
});
