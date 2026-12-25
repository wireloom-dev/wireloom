import { Component, computed, inject, input, signal } from '@angular/core';
import { MarkerType, edgePaths, getStraightPath, type Edge, type EdgeEndpoints, type Node } from '@wireloom/kernel';
import {
  EdgeLayer,
  EdgesState,
  FLOW_OVERRIDES,
  FlowEvents,
  FlowOptions,
  InputPipeline,
  NodesState,
  SpatialService,
  ViewportState,
  injectEdgeContext,
  injectFlowEvent,
  provideEdgeLayer,
  provideWireloom,
  withDefaults,
  withEdgePaths,
  withMessages,
  type EdgeRenderer as LayerRenderer,
  type FlowErrorEvent,
} from '@wireloom/primitives';
import {
  FakeViewportState,
  RenderCounter,
  chainEdges,
  gridNodes,
  nestedNodes,
  provideFake,
  render,
  renderOnServer,
  SampleDriver,
  targetOf,
  testNode,
} from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { EdgeLabel } from '../portals';
import { EdgeTypeRegistry, type EdgeTypes } from '../types/type-registry';
import {
  BaseEdge,
  BezierEdge,
  EdgeText,
  SimpleBezierEdge,
  SmoothStepEdge,
  StepEdge,
  StraightEdge,
  WlEdgeType,
} from './index';

const SVG = 'http://www.w3.org/2000/svg';
const renders = new RenderCounter();
let runtime: {
  edges: EdgesState;
  nodes: NodesState;
  events: FlowEvents;
  input: InputPipeline;
  options: FlowOptions;
  spatial: SpatialService;
  viewport: ViewportState;
};

@Component({ selector: 'app-probe', template: '' })
class Probe {
  constructor() {
    runtime = {
      edges: inject(EdgesState),
      nodes: inject(NodesState),
      events: inject(FlowEvents),
      input: inject(InputPipeline),
      options: inject(FlowOptions),
      spatial: inject(SpatialService),
      viewport: inject(ViewportState),
    };
  }
}

/** A custom edge as an application writes it: what upstream passes, and HTML in a label. */
@Component({
  selector: 'g[appButtonEdge]',
  imports: [BaseEdge, EdgeLabel],
  template: `
    <svg:g wlBaseEdge [path]="path()" [interactionWidth]="interactionWidth()" />
    <svg:circle r="4" [attr.cx]="sourceX()" />
    <wl-edge-label selectEdgeOnClick>{{ edge.id() }} {{ data()?.['title'] }}</wl-edge-label>
  `,
})
class ButtonEdge {
  readonly sourceX = input.required<number>();
  readonly sourceY = input.required<number>();
  readonly targetX = input.required<number>();
  readonly targetY = input.required<number>();
  readonly data = input<Record<string, unknown>>();
  readonly interactionWidth = input<number>();
  protected readonly edge = injectEdgeContext();
  protected readonly path = computed(
    () =>
      getStraightPath({
        sourceX: this.sourceX(),
        sourceY: this.sourceY(),
        targetX: this.targetX(),
        targetY: this.targetY(),
      })[0],
  );
}

@Component({ selector: 'app-html-edge', template: '<b>{{ other() }}</b>' })
class HtmlEdge {
  readonly other = input('');
}

@Component({
  selector: 'app-page',
  imports: [Probe, WlEdgeType, Wireloom],
  template: `
    <wire-loom
      id="flow"
      [(nodes)]="nodes"
      [(edges)]="edges"
      [edgeTypes]="types()"
      [elementsSelectable]="selectable()"
      [edgesFocusable]="focusable()"
      [edgesReconnectable]="reconnectable()"
      [reconnectRadius]="radius()"
      [defaultMarkerColor]="markerColor()"
      (flowError)="errors.push($event)"
    >
      <app-probe />
      <ng-template wlEdgeType="counted" let-edge let-id="id">
        <svg:path [attr.d]="'M' + edge.sourceX + ',0 L' + edge.targetX + ',0'" />
        {{ id }}
      </ng-template>
      <ng-template wlEdgeType="wrong"><b>text</b></ng-template>
    </wire-loom>
  `,
})
class Page {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0), testNode('b', 200, 100), testNode('c', 0, 300)]);
  readonly edges = signal<Edge[]>([{ id: 'e', source: 'a', target: 'b' }]);
  readonly types = signal<EdgeTypes>({ button: ButtonEdge, html: HtmlEdge, counting: Counted, still: Still });
  readonly selectable = signal(true);
  readonly focusable = signal(true);
  readonly reconnectable = signal<boolean | undefined>(undefined);
  readonly radius = signal<number | undefined>(undefined);
  readonly markerColor = signal<string | null>('#b1b1b7');
  readonly errors: FlowErrorEvent[] = [];
}

@Component({
  selector: 'g[appCounted]',
  template: '{{ edge.sourceX() }}{{ edge.targetX() }}{{ renders.count(edge.id()) }}',
})
class Counted {
  protected readonly renders = renders;
  protected readonly edge = injectEdgeContext();
}
@Component({ selector: 'g[appStill]', template: `{{ data()?.['title'] }}{{ renders.count('still') }}` })
class Still {
  protected readonly renders = renders;
  readonly data = input<Record<string, unknown>>();
}

const ends: EdgeEndpoints = {
  sourceX: 50,
  sourceY: 40,
  targetX: 250,
  targetY: 100,
  sourcePosition: 'bottom',
  targetPosition: 'top',
};

/** The page with one edge from `a` to `b`. */
async function setup(edge: Partial<Edge> = {}, providers: Parameters<typeof render>[1] = []) {
  const page = await render(Page, providers);
  const show = async (...edges: Partial<Edge>[]) => {
    page.component.edges.set(edges.map((fields, i) => ({ id: `e${String(i)}`, source: 'a', target: 'b', ...fields })));
    await page.fixture.whenStable();
  };
  await show({ id: 'e', ...edge });
  const all = (selector: string) => [...page.host.querySelectorAll(selector)];
  const line = () => page.host.querySelector('.angular-flow__edge-path');
  return { ...page, all, show, line, group: () => page.element('[data-id="e"]') };
}
const classesOf = (element: Element) => [...element.classList].sort().join(' ');
const attributes = (element: Element | null | undefined) =>
  Object.fromEntries([...(element?.attributes ?? [])].map(({ name, value }) => [name, value]));

describe('the element of an edge', () => {
  it('has the classes and the attributes of upstream', async () => {
    const { group } = await setup({ class: 'mine', className: 'react', selected: true, animated: true });
    expect(attributes(group())).toMatchObject({
      tabindex: '0',
      role: 'group',
      'aria-roledescription': 'edge',
      'aria-label': 'Edge from a to b',
      'aria-describedby': 'angular-flow__edge-desc-flow',
      'data-id': 'e',
      'data-testid': 'wl__edge-e',
    });
    expect(classesOf(group())).toEqual(
      'angular-flow__edge angular-flow__edge-default animated mine nopan react selectable selected wl-edge',
    );
    expect(group().parentElement?.localName).toBe('svg');
    expect(group().parentElement?.parentElement?.className).toBe('wl-edge-layer angular-flow__edges');
  });

  it('follows the options, and the fields of the edge win', async () => {
    const { component, fixture, group, show } = await setup();
    component.selectable.set(false);
    component.focusable.set(false);
    await fixture.whenStable();
    expect(classesOf(group())).toBe('angular-flow__edge angular-flow__edge-default nopan wl-edge');
    expect(attributes(group())).toMatchObject({ role: 'img' });
    expect(group().hasAttribute('tabindex')).toBe(false);
    expect(group().hasAttribute('aria-describedby')).toBe(false);
    await show({ id: 'e', selectable: true, focusable: true, ariaRole: 'link' });
    expect(group().classList.contains('selectable')).toBe(true);
    expect(attributes(group())).toMatchObject({ role: 'link', tabindex: '0' });
  });

  it('has the label of the edge, the one of upstream, or none for null', async () => {
    const { group, show } = await setup({ ariaLabel: 'my edge' });
    expect(group().getAttribute('aria-label')).toBe('my edge');
    await show({ id: 'e', ariaLabel: '' });
    expect(group().getAttribute('aria-label')).toBe('Edge from a to b');
    await show({ id: 'e', ariaLabel: null as unknown as string });
    expect(group().hasAttribute('aria-label')).toBe(false);
  });

  it('takes its texts from the messages', async () => {
    const { group } = await setup({}, [
      provideWireloom(
        withMessages({
          'edge.ariaLabel': ({ id, source, target }) => `Kante ${id} von ${source} nach ${target}`,
          'edge.ariaRoleDescription': 'Kante',
        }),
      ),
    ]);
    expect(attributes(group())).toMatchObject({
      'aria-label': 'Kante e von a nach b',
      'aria-roledescription': 'Kante',
    });
  });

  it('writes every entry of domAttributes, which wins, and takes it back', async () => {
    const { group, show } = await setup({
      domAttributes: { 'data-x': 1, tabIndex: -1, role: 'note', 'aria-hidden': true, title: null, onclick: 'alert()' },
    });
    expect(attributes(group())).toMatchObject({ 'data-x': '1', tabindex: '-1', role: 'note', 'aria-hidden': 'true' });
    expect(group().hasAttribute('title')).toBe(false);
    expect(group().hasAttribute('onclick')).toBe(false);
    await show({ id: 'e' });
    expect(group().hasAttribute('data-x')).toBe(false);
    expect(group().getAttribute('role')).toBe('group');
  });

  it('is not there for a hidden edge and for one without end points; the others are', async () => {
    const { all, component, fixture, show } = await setup();
    await show({ id: 'hidden', hidden: true }, { id: 'broken', target: 'nobody' }, { id: 'fine' });
    expect(all('.angular-flow__edge').map((edge) => edge.getAttribute('data-id'))).toEqual(['fine']);
    expect(component.errors).not.toContainEqual(expect.objectContaining({ code: '011' }));
    runtime.edges.updateEdge('hidden', { hidden: false });
    await fixture.whenStable();
    expect(all('.angular-flow__edge')).toHaveLength(2);
  });
});

describe('the path of an edge', () => {
  it('has the style of the edge, as an object or as a string', async () => {
    const { element, show } = await setup({
      style: { stroke: 'red', strokeWidth: 2, opacity: 0.5, '--mine': 3, 'stroke-dasharray': '5' },
    });
    const style = () => element('.angular-flow__edge-path').getAttribute('style') ?? '';
    for (const part of ['stroke: red', 'stroke-width: 2;', 'opacity: 0.5', '--mine: 3', 'stroke-dasharray: 5'])
      expect(style()).toContain(part);
    await show({ id: 'e', style: 'stroke: blue' });
    expect(style()).toBe('stroke: blue;');
  });

  it('has a wide invisible path beside it, unless the width is 0', async () => {
    const { host, line, show } = await setup();
    const wide = () => host.querySelector('.angular-flow__edge-interaction');
    expect(attributes(wide())).toMatchObject({
      d: line()?.getAttribute('d'),
      fill: 'none',
      'stroke-opacity': '0',
      'stroke-width': '20',
    });
    await show({ id: 'e', interactionWidth: 42 });
    expect(wide()?.getAttribute('stroke-width')).toBe('42');
    await show({ id: 'e', interactionWidth: 0 });
    expect(wide()).toBeNull();
  });

  it.each(Object.entries(edgePaths))('is the one of the type %s', async (type, path) => {
    const { group, line, show } = await setup({ type });
    expect(line()?.getAttribute('d')).toBe(path(ends)[0]);
    expect(group().classList).toContain(`angular-flow__edge-${type}`);
    const pathOptions = { curvature: 0.9, offset: 60, borderRadius: 9 };
    await show({ id: 'e', type, pathOptions });
    expect(line()?.getAttribute('d')).toBe(path({ ...ends, ...pathOptions })[0]);
  });

  it('is the one of a function that was registered, with its label position', async () => {
    const providers = [provideWireloom(withEdgePaths({ hook: () => ['M1,2 L3,4', 30, 40, 0, 0] }))];
    const { component, element, group, line } = await setup({ type: 'hook', label: 'here' }, providers);
    expect(line()?.getAttribute('d')).toBe('M1,2 L3,4');
    expect(group().getAttribute('class')).toContain('angular-flow__edge-hook');
    expect(element('.angular-flow__edge-textwrapper').getAttribute('transform')).toBe('translate(30 40)');
    expect(component.errors).toEqual([]);
  });

  it('falls back to the default type and reports it once', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { component, group, line, show } = await setup({ type: 'nobody' });
    await show({ id: 'e', type: 'nobody' }, { type: 'nobody' });
    expect(line()?.getAttribute('d')).toBe(edgePaths.default(ends)[0]);
    expect(group().getAttribute('class')).toContain('angular-flow__edge-default');
    expect(component.errors).toEqual([
      { code: '011', message: 'Edge type "nobody" not found. Using fallback type "default".' },
    ]);
    warn.mockRestore();
  });
});

describe('the reconnect anchors of an edge', () => {
  it('are there with edgesReconnectable, for the ends the edge allows', async () => {
    const { all, component, fixture, show } = await setup();
    const kinds = () =>
      all('.angular-flow__edgeupdater').map(({ classList }) => /updater-(\w+)/.exec(classList.value)?.[1]);
    const [source, target] = ['source', 'target'];
    expect(kinds()).toEqual([]);
    await show({ id: 'e', reconnectable: true });
    expect(kinds()).toEqual([source, target]);
    component.reconnectable.set(true);
    await show({ id: 'e' });
    expect(kinds()).toEqual([source, target]);
    await show({ id: 'e', reconnectable: 'source' });
    expect(kinds()).toEqual([source]);
    await show({ id: 'e', reconnectable: 'target' });
    expect(kinds()).toEqual([target]);
    await show({ id: 'e', reconnectable: false });
    expect(kinds()).toEqual([]);
    component.reconnectable.set(undefined);
    await fixture.whenStable();
    expect(kinds()).toEqual([]);
  });

  it('are circles of reconnectRadius beside the handles, on top of the look of any type', async () => {
    const { all, component, fixture, group, show } = await setup({ reconnectable: true });
    const values = () =>
      all('.angular-flow__edgeupdater').map((circle) =>
        ['cx', 'cy', 'r'].map((name) => Number(circle.getAttribute(name))),
      );
    expect(values()).toEqual([
      [ends.sourceX, ends.sourceY + 10, 10],
      [ends.targetX, ends.targetY - 10, 10],
    ]);
    component.radius.set(15);
    await fixture.whenStable();
    expect(values()[0]).toEqual([ends.sourceX, ends.sourceY + 15, 15]);
    const [a, b, c] = component.nodes();
    if (!a || !b || !c) throw new Error('The page has three nodes.');
    const handles = [
      { type: 'source', position: 'right', x: 100, y: 20, width: 0, height: 0 },
      { type: 'target', position: 'left', x: 0, y: 20, width: 0, height: 0 },
    ] as Node['handles'];
    component.nodes.set([{ ...a, handles }, { ...b, handles }, c] as Node[]);
    await show({ id: 'e', reconnectable: true, type: 'button' });
    expect(values()).toEqual([
      [115, 20, 15],
      [185, 120, 15],
    ]);
    expect(group().lastElementChild?.classList).toContain('angular-flow__edgeupdater-target');
  });

  it('mark the edge while the pointer is on one, and replace its look while they move', async () => {
    const { component, fixture, group, line } = await setup({ reconnectable: true });
    const driver = new SampleDriver(runtime.input, { now: () => 0 });
    const anchor = targetOf({ kind: 'reconnect-anchor', edgeId: 'e', type: 'target' });
    driver.move({ x: 250, y: 90 }, anchor);
    await fixture.whenStable();
    expect(group().classList).toContain('updating');
    driver.move({ x: 0, y: 200 }, targetOf({ kind: 'pane' }));
    await fixture.whenStable();
    expect(group().classList).not.toContain('updating');

    driver.down({ x: 250, y: 90 }, anchor);
    driver.move({ x: 150, y: 200 }, targetOf({ kind: 'pane' }));
    await fixture.whenStable();
    expect(line()).toBeNull();
    driver.up();
    await fixture.whenStable();
    expect(line()).not.toBeNull();

    driver.down({ x: 250, y: 90 }, anchor);
    driver.move({ x: 50, y: 300 }, targetOf({ kind: 'handle', nodeId: 'c', handleId: null, type: 'target' }));
    driver.up();
    await fixture.whenStable();
    expect(component.edges()).toMatchObject([{ id: 'xy-edge__a-c', source: 'a', target: 'c', reconnectable: true }]);
    expect(line()).not.toBeNull();
  });
});

describe('the label of an edge', () => {
  it('has the fields and the classes of upstream', async () => {
    const { element, host, show } = await setup({
      label: 'yes',
      labelStyle: { fill: 'red', fontWeight: 700 },
      labelBgStyle: { fill: 'blue' },
      labelBgPadding: [3, 5],
      labelBgBorderRadius: 6,
    });
    const text = element('.angular-flow__edge-textwrapper > text.angular-flow__edge-text');
    expect(text.textContent).toBe('yes');
    expect(text.getAttribute('style')).toBe('fill: red; font-weight: 700;');
    expect(attributes(element('rect.angular-flow__edge-textbg'))).toMatchObject({
      x: '-3',
      y: '-5',
      width: '6',
      height: '10',
      rx: '6',
      ry: '6',
      style: 'fill: blue;',
    });
    await show({ id: 'e', label: 1, labelShowBg: false });
    expect(element('.angular-flow__edge-text').textContent).toBe('1');
    expect(host.querySelector('.angular-flow__edge-textbg')).toBeNull();
    await show({ id: 'e', label: '' });
    expect(host.querySelector('.angular-flow__edge-textwrapper')).toBeNull();
  });
});

describe('markers', () => {
  it('are defined once per flow and referred to by the id of upstream', async () => {
    const { all, element, host, show } = await setup();
    expect(host.querySelector('.angular-flow__marker')).toBeNull();
    const marker = { type: MarkerType.ArrowClosed, color: 'red', width: 20, strokeWidth: 2, orient: 'auto' };
    await show(
      { id: 'e', markerStart: 'mine', markerEnd: marker },
      { markerEnd: marker, markerStart: { type: 'arrow' } },
    );
    expect(all('marker.angular-flow__arrowhead')).toHaveLength(2);
    const id = 'flow__color=red&orient=auto&strokeWidth=2&type=arrowclosed&width=20';
    const lines = all('.angular-flow__edge-path');
    expect(lines.map((path) => path.getAttribute('marker-end'))).toEqual([`url('#${id}')`, `url('#${id}')`]);
    expect(lines.map((path) => path.getAttribute('marker-start'))).toEqual([
      "url('#mine')",
      "url('#flow__type=arrow')",
    ]);
    const [open, closed] = [...all('marker')].sort((a, b) => b.id.length - a.id.length).reverse();
    expect(closed?.id).toBe(id);
    expect(attributes(closed)).toMatchObject({
      markerWidth: '20',
      markerHeight: '12.5',
      viewBox: '-10 -10 20 20',
      markerUnits: 'strokeWidth',
      orient: 'auto',
      refX: '0',
      refY: '0',
    });
    expect(closed?.firstElementChild?.getAttribute('class')).toBe('arrowclosed');
    expect(closed?.firstElementChild?.getAttribute('points')).toBe('-5,-4 0,0 -5,4 -5,-4');
    expect(closed?.firstElementChild?.getAttribute('style')).toBe('stroke-width: 2; stroke: red; fill: red;');
    expect(open?.firstElementChild?.getAttribute('style')).toBe('stroke-width: 1; stroke: rgb(177, 177, 183);');
    expect(open?.firstElementChild?.getAttribute('fill')).toBe('none');
    expect(element('.angular-flow__marker').getAttribute('aria-hidden')).toBe('true');
    expect(element('.angular-flow__edges').firstElementChild).toBe(element('.angular-flow__marker'));
  });

  it('of an unknown type are reported', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { all, component } = await setup({ markerEnd: { type: 'star' as MarkerType } });
    expect(all('marker')).toHaveLength(0);
    expect(component.errors).toEqual([{ code: '009', message: 'Marker type "star" doesn\'t exist.' }]);
    warn.mockRestore();
  });
});

describe('the stacking order', () => {
  it('is on the svg of each edge, and follows zIndex, sub flows and the selection', async () => {
    const { all, component, fixture } = await setup();
    component.nodes.set(nestedNodes().concat(testNode('root', 0, 0)));
    component.edges.set([
      { id: 'plain', source: 'free', target: 'root' },
      { id: 'raised', source: 'free', target: 'root', zIndex: 7 },
      { id: 'child', source: 'free', target: 'a' },
      { id: 'children', source: 'a', target: 'b' },
    ]);
    await fixture.whenStable();
    const order = () => all('svg:has(> .angular-flow__edge)').map((svg) => (svg as SVGElement).style.zIndex);
    expect(order()).toEqual(['0', '7', '1', '1']);
    runtime.edges.updateEdge('plain', { selected: true });
    await fixture.whenStable();
    expect(order()[0]).toBe('1000');
  });

  it('is not worked out for an edge that is not drawn', async () => {
    const { show } = await setup();
    const zIndex = vi.spyOn(runtime.edges, 'zIndex');
    await show({ id: 'e' }, { id: 'hidden', hidden: true }, { id: 'nowhere', target: 'nobody' });
    expect([...new Set(zIndex.mock.calls.flat())]).not.toContain('hidden');
    expect([...new Set(zIndex.mock.calls.flat())]).not.toContain('nowhere');
    await show({ id: 'e' }, { id: 'hidden' });
    expect(zIndex).toHaveBeenCalledWith('hidden');
  });
});

describe('a custom edge', () => {
  it('is a component that gets the properties it declares', async () => {
    const { element, group, component, fixture } = await setup({ type: 'button', data: { title: 'one' } });
    expect(group().getAttribute('class')).toContain('angular-flow__edge-button');
    const custom = element('g[appButtonEdge]');
    expect(custom.parentElement).toBe(group());
    expect(custom.namespaceURI).toBe(SVG);
    expect(element('circle').getAttribute('cx')).toBe('50');
    expect(element('.angular-flow__edge-interaction').getAttribute('stroke-width')).toBe('20');
    const [, x, y] = edgePaths.default(ends);
    const label = element('.angular-flow__edgelabel-renderer .angular-flow__edge-label');
    expect(label.textContent.trim()).toBe('e one');
    // `<wl-edge-label>` asks the edge around it where to go.
    expect(label.style.transform.replaceAll(' ', '')).toContain(`translate(${String(x)}px,${String(y)}px)`);
    runtime.nodes.updateNode('a', { position: { x: 10, y: 0 } });
    runtime.edges.updateEdgeData('e', { title: 'two' });
    await fixture.whenStable();
    expect(element('g[appButtonEdge]')).toBe(custom);
    expect(element('circle').getAttribute('cx')).toBe('60');
    expect(label.textContent.trim()).toBe('e two');
    expect(component.errors).toEqual([]);
  });

  it('is a template, which wins over a component of the same name', async () => {
    const { component, element, fixture, show } = await setup({ type: 'counted' });
    component.types.set({ counted: ButtonEdge });
    await fixture.whenStable();
    expect(element('[data-id="e"] > path').getAttribute('d')).toBe('M50,0 L250,0');
    expect(element('[data-id="e"] > path').namespaceURI).toBe(SVG);
    await show({ id: 'e', type: 'button' });
    component.types.set({ button: ButtonEdge, default: BezierEdge });
    await fixture.whenStable();
    expect(element('g[appButtonEdge]')).toBeDefined();
    await show({ id: 'e' });
    expect(element('[data-id="e"] > g[wlBezierEdge] path').getAttribute('d')).toBe(edgePaths.default(ends)[0]);
  });

  it('is reported when its elements are not SVG', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { component, show } = await setup({ type: 'html' });
    const codes = () => component.errors.splice(0).map(({ code }) => code);
    expect(codes()).toEqual(['edge-selector', 'unbound-input', 'wrong-namespace']);
    await show({ id: 'e', type: 'wrong' });
    expect(component.errors[0]?.message).toContain('has a <b> that is HTML');
    expect(codes()).toEqual(['wrong-namespace']);
    warn.mockRestore();
  });
});

describe('what runs again', () => {
  it('is only the edges of the node that moved, and one view for an edge that comes or goes', async () => {
    const { all, component, fixture } = await setup();
    const nodes = gridNodes(30);
    component.nodes.set(nodes);
    component.edges.set(chainEdges(nodes).map((edge) => ({ ...edge, type: 'counting' })));
    await fixture.whenStable();
    const before = all('.angular-flow__edge');
    renders.take();
    runtime.nodes.updateNode('n5', { position: { x: 1, y: 1 } });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ e4: 1, e5: 1 });
    runtime.edges.addEdges({ id: 'new', source: 'n1', target: 'n9', type: 'counting' });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ new: 1 });
    runtime.edges.setEdges((edges) => edges.filter(({ id }) => id !== 'e3'));
    await fixture.whenStable();
    expect(renders.take()).toEqual({});
    expect(all('.angular-flow__edge').slice(0, -1)).toEqual(before.filter((_, i) => i !== 3));
  });

  it('looks a type up once for all its edges', async () => {
    const { component, fixture } = await setup();
    const resolve = vi.spyOn(EdgeTypeRegistry.prototype, 'resolve');
    const nodes = gridNodes(30);
    component.nodes.set(nodes);
    component.edges.set(chainEdges(nodes).map((edge) => ({ ...edge, type: 'counting' })));
    await fixture.whenStable();
    expect(resolve.mock.calls).toEqual([['counting']]);
  });

  it('is nothing in a view that reads only the data', async () => {
    const { fixture, group } = await setup({ type: 'still', data: { title: 'same' } });
    renders.take();
    runtime.nodes.updateNode('a', { position: { x: 1, y: 1 } });
    await fixture.whenStable();
    expect(renders.take()).toEqual({});
    expect(group().textContent).toContain('same');
  });
});

describe('what a plain edge costs', () => {
  it('is three blocks of the template, and one write of its classes for each change of them', async () => {
    const { element, fixture, group, show } = await setup();
    const comments = document.createNodeIterator(element('.angular-flow__edges > svg'), NodeFilter.SHOW_COMMENT);
    let blocks = 0;
    while (comments.nextNode()) blocks += 1;
    expect(blocks).toBe(3);

    const added = vi.spyOn(DOMTokenList.prototype, 'add');
    const written = vi.spyOn(Element.prototype, 'setAttribute');
    await show({ id: 'e', selected: true, animated: true });
    expect(added.mock.contexts).not.toContain(group().classList);
    const names = () => written.mock.calls.flatMap(([name], i) => (written.mock.contexts[i] === group() ? [name] : []));
    expect(names()).toEqual(['class']);
    expect(written.mock.calls.filter(([name]) => name === 'd')).toEqual([]);
    written.mockClear();
    runtime.nodes.updateNode('a', { position: { x: 9, y: 9 } });
    await fixture.whenStable();
    expect(names()).toEqual([]);
  });

  it('is one write of the path of each edge at a node that moves, and none of the others', async () => {
    const { all, fixture, show } = await setup();
    await show({}, {}, { source: 'b', target: 'c' });
    const written = vi.spyOn(Element.prototype, 'setAttribute');
    // The spy of the test before is the same one.
    written.mockClear();
    runtime.nodes.updateNode('a', { position: { x: 9, y: 9 } });
    await fixture.whenStable();
    const lines = written.mock.contexts.filter((_, i) => written.mock.calls[i]?.[0] === 'd');
    expect(lines).toEqual([...all('[data-id="e0"] path'), ...all('[data-id="e1"] path')]);
  });

  it('has the path of its nodes after any mix of moves and other changes', async () => {
    const { all, fixture, show, line } = await setup();
    const path = () => line()?.getAttribute('d');
    const place = async (x: number) => {
      runtime.nodes.updateNode('a', { position: { x, y: x } });
      await fixture.whenStable();
      return path();
    };
    const atHome = path();
    const away = await place(40);
    expect(away).not.toBe(atHome);
    // The view runs for the look while the path is one that its bindings have not seen.
    await show({ id: 'e', style: { stroke: 'red' } });
    expect(path()).toBe(away);
    // The path the bindings had last, together with another look: the binding itself would write nothing.
    await place(70);
    runtime.nodes.updateNode('a', { position: { x: 40, y: 40 } });
    runtime.edges.updateEdge('e', { style: { stroke: 'blue' } });
    await fixture.whenStable();
    expect(path()).toBe(away);
    expect(new Set(all('[data-id="e"] path').map((each) => each.getAttribute('d')))).toEqual(new Set([away]));
    // Hidden and shown again before the view runs: the elements are the same ones.
    await place(70);
    runtime.edges.updateEdge('e', { hidden: true });
    runtime.nodes.updateNode('a', { position: { x: 40, y: 40 } });
    runtime.edges.updateEdge('e', { hidden: false });
    await fixture.whenStable();
    expect(path()).toBe(away);
    // And with a label the edge has another block.
    await place(70);
    await show({ id: 'e', label: 'with a label' });
    expect(await place(40)).toBe(away);
    await show({ id: 'e' });
    expect(await place(0)).toBe(atHome);
  });
});

describe('a template of an edge type', () => {
  it('is the look of the type while it exists', async () => {
    @Component({
      imports: [WlEdgeType, Wireloom],
      template: `
        <wire-loom [nodes]="nodes" [edges]="edges">
          @if (shown()) {
            <ng-template wlEdgeType="link"><svg:circle r="5" /></ng-template>
          }
        </wire-loom>
      `,
    })
    class Toggled {
      readonly shown = signal(true);
      readonly nodes = [testNode('a', 0, 0), testNode('b', 200, 100)];
      readonly edges: Edge[] = [{ id: 'e', source: 'a', target: 'b', type: 'link' }];
    }
    const { component, fixture, host } = await render(Toggled);
    expect(host.querySelector('[data-id="e"] circle')).not.toBeNull();
    component.shown.set(false);
    await fixture.whenStable();
    expect(host.querySelector('[data-id="e"] circle')).toBeNull();
    expect(host.querySelector('[data-id="e"] .angular-flow__edge-path')).not.toBeNull();
  });

  it('runs again as a component does, unless the component it is written in runs', async () => {
    @Component({
      imports: [Probe, WlEdgeType, Wireloom],
      template: `
        <wire-loom [defaultNodes]="nodes" [defaultEdges]="edges">
          <app-probe />
          <ng-template wlEdgeType="link" let-edge>{{ edge.sourceX }}{{ renders.count(edge.id) }}</ng-template>
          <ng-template wlEdgeType="still" let-data="data"
            >{{ data?.['title'] }}{{ renders.count('still') }}</ng-template
          >
        </wire-loom>
      `,
    })
    class Uncontrolled {
      readonly nodes = gridNodes(4);
      readonly edges = chainEdges(this.nodes).map((edge, i) => ({ ...edge, type: i === 0 ? 'still' : 'link' }));
      protected readonly renders = renders;
    }
    const { fixture } = await render(Uncontrolled);
    expect(renders.take()).toMatchObject({ still: 1, e1: 1, e2: 1 });
    runtime.nodes.updateNode('n1', { position: { x: 1, y: 1 } });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ e1: 1 });
  });
});

describe('the seams', () => {
  it('render what the spatial service calls visible', async () => {
    const visible = signal<readonly string[]>(['e1']);
    const { all, show, fixture } = await setup({}, [
      {
        provide: FLOW_OVERRIDES,
        useValue: [provideFake(SpatialService, { visibleEdgeIds: visible, visibleNodeIds: signal([]) })],
      },
    ]);
    await show({}, {}, {});
    expect(all('.angular-flow__edge').map((edge) => edge.getAttribute('data-id'))).toEqual(['e1']);
    visible.set(['e0', 'e2']);
    await fixture.whenStable();
    expect(all('.angular-flow__edge').map((edge) => edge.getAttribute('data-id'))).toEqual(['e0', 'e2']);
  });

  it('offer a layer the edges without a component or a template', async () => {
    const asked = new Set<string | undefined>();
    class Layer extends EdgeLayer {
      override draws({ type }: Edge): boolean {
        asked.add(type);
        return true;
      }
      override create(): LayerRenderer {
        const nothing = () => undefined;
        return { setScene: nothing, update: nothing, draw: nothing, destroy: nothing };
      }
    }
    const { all, show } = await setup({}, [
      provideEdgeLayer(() => new Layer()),
      { provide: FLOW_OVERRIDES, useValue: [{ provide: ViewportState, useClass: FakeViewportState }] },
    ]);
    await show({ id: 'plain' }, { id: 'step', type: 'step' }, { id: 'custom', type: 'button' });
    expect(all('.angular-flow__edge').map((edge) => edge.getAttribute('data-id'))).toEqual(['custom']);
    expect([...asked]).toEqual([undefined, 'step']);
  });

  describe('with a layer and onlyRenderVisibleElements', () => {
    /** An edge every 200 units, 100 wide. The view of 800 has the first four. */
    const column = (count: number) => ({
      nodes: Array.from({ length: 2 * count }, (_, i) =>
        testNode(`${i % 2 === 0 ? 'a' : 'b'}${String(i >> 1)}`, (i >> 1) * 200, (i % 2) * 100),
      ),
      edges: Array.from({ length: count }, (_, i): Edge => ({
        id: String(i),
        source: `a${String(i)}`,
        target: `b${String(i)}`,
      })),
    });

    async function open(change: (edges: Edge[]) => Edge[] = (edges) => edges, withLayer = true) {
      let painted: readonly string[] = [];
      const draws = vi.fn(({ type }: Edge) => type !== 'counted');
      class Layer extends EdgeLayer {
        override readonly draws = draws;
        override create(): LayerRenderer {
          const nothing = () => undefined;
          return {
            setScene: (scene) => {
              painted = scene.edges.map(({ id }) => id);
            },
            update: nothing,
            draw: nothing,
            destroy: nothing,
          };
        }
      }
      const { nodes, edges } = column(20);
      const page = await setup({}, [
        ...(withLayer ? [provideEdgeLayer(() => new Layer())] : []),
        provideWireloom(withDefaults({ onlyRenderVisibleElements: true })),
        { provide: FLOW_OVERRIDES, useValue: [{ provide: ViewportState, useClass: FakeViewportState }] },
      ]);
      const { component, fixture, all } = page;
      component.nodes.set(nodes);
      component.edges.set(change(edges));
      await fixture.whenStable();
      const search = vi.spyOn(runtime.spatial, 'edgesIn');
      draws.mockClear();
      return {
        component,
        search,
        draws,
        painted: () => painted.join(' '),
        svg: () =>
          all('.angular-flow__edge')
            .map((edge) => edge.getAttribute('data-id'))
            .join(' '),
        settle: () => fixture.whenStable(),
        look: async (x: number, zoom = 1) => {
          await runtime.viewport.setViewport({ x, y: 0, zoom });
          await fixture.whenStable();
        },
      };
    }

    it('the layer has the edges around the view too, and the same ones until an edge is missing', async () => {
      const { draws, look, painted, search } = await open();
      expect(painted()).toBe('0 1 2 3 4');
      await look(-50);
      await look(-190);
      expect(search).not.toHaveBeenCalled();
      expect(draws).not.toHaveBeenCalled();
      await look(-250);
      expect(search).toHaveBeenCalledOnce();
      expect(painted()).toBe('1 2 3 4 5');
      await look(-2000);
      expect(painted()).toBe('10 11 12 13 14');
    });

    it('a node that moves changes nothing for it, unless an edge comes into view', async () => {
      const { draws, painted, search, settle } = await open();
      for (const x of [10, 20, 30]) {
        runtime.nodes.updateNode('a1', { position: { x: 200 + x, y: 0 } });
        await settle();
      }
      expect(search).not.toHaveBeenCalled();
      expect(draws).not.toHaveBeenCalled();
      runtime.nodes.updateNode('a15', { position: { x: 0, y: 300 } });
      await settle();
      expect(painted()).toBe('0 1 2 3 4 15');
    });

    it('it hears of edges that come, go, change their order or are hidden', async () => {
      const { component, look, painted, search, settle } = await open((edges) =>
        edges.map((edge) => (edge.id === '1' ? { ...edge, hidden: true } : edge)),
      );
      expect(painted()).toBe('0 2 3 4');
      await look(5);
      // An edge in view that is hidden is none that is missing.
      expect(search).not.toHaveBeenCalled();
      component.edges.update((edges) => edges.map((edge) => ({ ...edge, hidden: edge.id === '2' })));
      await settle();
      expect(painted()).toBe('0 1 3 4');
      component.edges.update((edges) => [...edges].reverse());
      await settle();
      expect(painted()).toBe('4 3 1 0');
      component.edges.update((edges) => [
        ...edges.filter(({ id }) => id !== '0'),
        { id: 'new', source: 'a0', target: 'b1' },
      ]);
      await settle();
      expect(painted()).toBe('4 3 1 new');
    });

    it('it does not keep the whole diagram when the view comes close', async () => {
      const { look, painted } = await open();
      await look(0, 0.2);
      expect(painted().split(' ')).toHaveLength(20);
      await look(0, 0.15);
      await look(0, 0.12);
      expect(painted().split(' ')).toHaveLength(20);
      await look(0);
      expect(painted()).toBe('0 1 2 3 4');
    });

    it('it has all of them when the option ends', async () => {
      const { painted, settle } = await open();
      const end = runtime.options.connect({ onlyRenderVisibleElements: signal(false) });
      await settle();
      expect(painted().split(' ')).toHaveLength(20);
      end();
      await settle();
      expect(painted()).toBe('0 1 2 3 4');
    });

    it('the elements are those of the edges in view, and no others', async () => {
      const { look, painted, svg } = await open((edges) => edges.map((edge) => ({ ...edge, type: 'counted' })));
      expect([svg(), painted()]).toEqual(['0 1 2 3', '']);
      await look(-150);
      expect(svg()).toBe('1 2 3 4');
    });

    it('nothing of this is asked without a layer', async () => {
      const { look, search, svg } = await open(undefined, false);
      expect(svg()).toBe('0 1 2 3');
      await look(-450);
      expect(svg()).toBe('2 3 4 5 6');
      expect(search).not.toHaveBeenCalled();
    });
  });
});

describe('the outputs', () => {
  it('reach a child of the flow', async () => {
    const heard: string[] = [];
    @Component({ selector: 'app-child', template: '' })
    class Child {
      constructor() {
        injectFlowEvent('edgeClick', ({ edge }) => heard.push(edge.id));
      }
    }
    @Component({
      imports: [Child, Probe, Wireloom],
      template: '<wire-loom (edgeClick)="heard.push($event.edge.id)"><app-child /><app-probe /></wire-loom>',
    })
    class Heard {
      protected readonly heard = heard;
    }
    await render(Heard);
    runtime.events.emit('edgeClick', { event: new MouseEvent('click'), edge: { id: 'e', source: 'a', target: 'b' } });
    expect(heard).toEqual(['e', 'e']);
  });
});

describe('on the server', () => {
  it('has every edge with the path it has in the browser', async () => {
    const html = await renderOnServer(Page);
    expect(html).toContain(`d="${edgePaths.default(ends)[0]}"`);
    expect(html).toMatch(/<svg[^>]* style="z-index: ?0;?"[^>]*><g[^>]* class="wl-edge angular-flow__edge/);
    expect(html).toContain('data-testid="wl__edge-e"');
  });
});

describe('the building blocks', () => {
  @Component({
    imports: [BaseEdge, BezierEdge, EdgeText, SimpleBezierEdge, SmoothStepEdge, StepEdge, StraightEdge],
    template: `
      <svg>
        <g wlBaseEdge id="base" path="M0,0" label="yes" [labelX]="1" [labelY]="2" [pathStyle]="{ stroke: 'red' }"></g>
        <g wlBaseEdge class="bare" path="M0,0" label="no place" interactionWidth="0"></g>
        <g wlEdgeText [x]="1" [y]="2" label="text"><title>more</title></g>
        <g
          wlBezierEdge
          id="b"
          [sourceX]="0"
          [sourceY]="0"
          [targetX]="10"
          [targetY]="20"
          style="stroke: red"
          label="b"
        ></g>
        <g wlSimpleBezierEdge [sourceX]="0" [sourceY]="0" [targetX]="10" [targetY]="20" markerEnd="url(#m)"></g>
        <g wlSmoothStepEdge [sourceX]="0" [sourceY]="0" [targetX]="10" [targetY]="20" [pathOptions]="{ offset: 3 }"></g>
        <g wlStepEdge [sourceX]="0" [sourceY]="0" [targetX]="10" [targetY]="20" [interactionWidth]="0"></g>
        <g wlStraightEdge [sourceX]="0" [sourceY]="0" [targetX]="10" [targetY]="20" labelShowBg="false" label="s"></g>
      </svg>
    `,
  })
  class Blocks {}

  it('draw the same without a flow', async () => {
    const { element, host } = await render(Blocks);
    const points = { sourceX: 0, sourceY: 0, targetX: 10, targetY: 20 };
    const d = (selector: string) => element(`${selector} .angular-flow__edge-path`).getAttribute('d');
    expect(element('path#base').getAttribute('style')).toBe('stroke: red;');
    expect(element('[wlBaseEdge] [wlEdgeText]').getAttribute('transform')).toBe('translate(1 2)');
    expect(host.querySelector('.bare text')).toBeNull();
    expect(host.querySelector('.bare .angular-flow__edge-interaction')).toBeNull();
    expect(element('g[wlEdgeText] > title').textContent).toBe('more');
    expect(d('[wlBezierEdge]')).toBe(edgePaths.default(points)[0]);
    expect(element('path#b').getAttribute('style')).toBe('stroke: red;');
    expect(d('[wlSimpleBezierEdge]')).toBe(edgePaths.simplebezier(points)[0]);
    expect(element('[wlSimpleBezierEdge] path').getAttribute('marker-end')).toBe('url(#m)');
    expect(d('[wlSmoothStepEdge]')).toBe(edgePaths.smoothstep({ ...points, offset: 3 })[0]);
    expect(d('[wlStepEdge]')).toBe(edgePaths.step(points)[0]);
    expect(host.querySelectorAll('[wlStepEdge] path')).toHaveLength(1);
    expect(d('[wlStraightEdge]')).toBe(edgePaths.straight(points)[0]);
    expect(host.querySelector('[wlStraightEdge] rect')).toBeNull();
    for (const inside of host.querySelectorAll('svg *')) expect(inside.namespaceURI).toBe(SVG);
  });
});
