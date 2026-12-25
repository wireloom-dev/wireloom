import {
  Component,
  InjectionToken,
  inject,
  input,
  signal,
  viewChild,
  type EnvironmentProviders,
  type Provider,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideCssVarNamespacing } from '@angular/platform-browser';
import type { CoordinateExtent, Node, PanelPosition, Viewport } from '@wireloom/kernel';
import {
  FLOW_OVERRIDES,
  InputPipeline,
  ViewportState,
  WlFlow,
  gesturePriorities,
  provideWireloom,
  withGestures,
  withMessages,
  type FlowGesture,
} from '@wireloom/primitives';
import { Wireloom } from '@wireloom/core';
import { RenderCounter, fake, render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { MiniMap, MiniMapNodeTemplate, type MiniMapClickEvent, type MiniMapNodeValue } from './public-api';

const renders = new RenderCounter();
const SVG = 'http://www.w3.org/2000/svg';

@Component({
  selector: 'app-root',
  imports: [MiniMap, Wireloom],
  template: `
    <wire-loom id="f" [(nodes)]="nodes" [(viewport)]="viewport" [translateExtent]="extent()" (flowError)="log('error')">
      @if (shown()) {
        <wl-minimap
          class="mine"
          [nodeColor]="nodeColor()"
          [nodeStrokeColor]="nodeStrokeColor()"
          [nodeClass]="nodeClass()"
          [nodeStrokeWidth]="nodeStrokeWidth()"
          [bgColor]="bgColor()"
          [maskColor]="maskColor()"
          [maskStrokeColor]="maskStrokeColor()"
          [maskStrokeWidth]="maskStrokeWidth()"
          [position]="position()"
          [pannable]="pannable()"
          [zoomable]="zoomable()"
          [inversePan]="inversePan()"
          [zoomStep]="zoomStep()"
          [ariaLabel]="ariaLabel()"
          (minimapClick)="clicks.push($event); log('minimap')"
          (nodeClick)="log('click ' + $event.node.id)"
          (nodeDoubleClick)="log('double ' + $event.node.id)"
          (nodeMouseEnter)="log('enter ' + $event.node.id)"
          (nodeMouseMove)="log('move ' + $event.node.id)"
          (nodeMouseLeave)="log('leave ' + $event.node.id)"
        />
      }
      @if (second()) {
        <wl-minimap id="second" pannable zoomable width="100" height="50" (nodeClick)="log('second')" />
      }
    </wire-loom>
    {{ renders.count('page') }}
  `,
})
class Page {
  protected readonly renders = renders;
  readonly state = viewChild.required(WlFlow, { read: ViewportState });
  readonly input = viewChild.required(WlFlow, { read: InputPipeline });
  readonly nodes = signal<Node[]>([
    testNode('a', 0, 0),
    testNode('b', 1900, 260, { selected: true, style: { backgroundColor: 'rgb(1, 2, 3)' } }),
    testNode('hidden', 5000, 0, { hidden: true }),
    { id: 'unknown', position: { x: 50, y: 50 }, data: {} },
  ]);
  readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
  readonly extent = signal<CoordinateExtent>([
    [-Infinity, -Infinity],
    [Infinity, Infinity],
  ]);
  readonly shown = signal(true);
  readonly second = signal(false);
  readonly nodeColor = signal<MiniMapNodeValue | undefined>(undefined);
  readonly nodeStrokeColor = signal<MiniMapNodeValue | undefined>(undefined);
  readonly nodeClass = signal<MiniMapNodeValue | undefined>(undefined);
  readonly nodeStrokeWidth = signal<number | undefined>(undefined);
  readonly bgColor = signal<string | undefined>(undefined);
  readonly maskColor = signal<string | undefined>(undefined);
  readonly maskStrokeColor = signal<string | undefined>(undefined);
  readonly maskStrokeWidth = signal<number | undefined>(undefined);
  readonly position = signal<PanelPosition>('bottom-right');
  readonly pannable = signal(false);
  readonly zoomable = signal(false);
  readonly inversePan = signal(false);
  readonly zoomStep = signal(1);
  readonly ariaLabel = signal<string | null | undefined>(undefined);
  readonly clicks: MiniMapClickEvent[] = [];
  readonly events: string[] = [];
  log(event: string): void {
    this.events.push(event);
  }
}

const size = { width: 800, height: 600 };

/** The page with a pane of 800 by 600. The nodes are 2000 wide, so the minimap has ten flow units per pixel. */
async function setup(providers: (Provider | EnvironmentProviders)[] = []) {
  TestBed.configureTestingModule({ providers });
  const page = await render(Page);
  const { component, fixture, host, element } = page;
  const set = async (change: () => void) => {
    change();
    await fixture.whenStable();
  };
  await set(() => {
    component.state().setSize(size);
  });
  const shapes = () => [...host.querySelectorAll<SVGRectElement>('.angular-flow__minimap-node')];
  const minimap = () => element('wl-minimap');
  const mask = () => element('.angular-flow__minimap-mask').getAttribute('d');
  const viewBox = () => element('wl-minimap svg').getAttribute('viewBox');
  const fire = (type: string, on: Element, x: number, y: number, init: PointerEventInit = {}) => {
    const { PointerEvent: Pointer, MouseEvent: Mouse } = window;
    const Type = type.startsWith('pointer') ? Pointer : Mouse;
    const event = new Type(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      isPrimary: true,
      buttons: type === 'pointerup' ? 0 : 1,
      ...init,
    });
    on.dispatchEvent(event);
    return event;
  };
  const drag = (on: Element, by: readonly (readonly [number, number])[], init: PointerEventInit = {}) => {
    fire('pointerdown', on, 100, 100, init);
    for (const [x, y] of by) fire('pointermove', on, 100 + x, 100 + y, init);
    const [x, y] = by.at(-1) ?? [0, 0];
    fire('pointerup', on, 100 + x, 100 + y, init);
    fire('click', on, 100 + x, 100 + y, { ...init, detail: 1 });
  };
  const wheel = (on: Element, deltaY: number, init: WheelEventInit = {}) => {
    const event = new WheelEvent('wheel', { bubbles: true, composed: true, cancelable: true, deltaY, ...init });
    on.dispatchEvent(event);
    return event;
  };
  const move = (id: string, x: number, y: number) =>
    set(() => {
      component.nodes.update((nodes) => nodes.map((node) => (node.id === id ? { ...node, position: { x, y } } : node)));
    });
  return { ...page, set, shapes, minimap, mask, viewBox, fire, drag, wheel, move, viewport: component.viewport };
}

describe('<wl-minimap>', () => {
  it('has the elements, the classes and the size of upstream, at the bottom right', async () => {
    const { component, element, minimap, set } = await setup();
    expect([...minimap().classList].sort()).toEqual([
      'angular-flow__minimap',
      'angular-flow__panel',
      'bottom',
      'mine',
      'right',
    ]);
    expect(minimap().getAttribute('data-testid')).toBe('wl__minimap');
    const svg = element('wl-minimap > .angular-flow__minimap-svg');
    expect([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('role')]).toEqual([
      '200',
      '150',
      'img',
    ]);
    for (const inside of [svg, ...svg.querySelectorAll('*')]) expect(inside.namespaceURI).toBe(SVG);
    await set(() => {
      component.position.set('top-left');
    });
    expect(minimap().className).toContain('top');
    expect(minimap().className).not.toContain('bottom');
  });

  it('has a shape for every node that is not hidden and has a size, where the node is', async () => {
    const { move, set, component, shapes } = await setup();
    const read = () =>
      shapes().map((shape) => ['x', 'y', 'width', 'height', 'rx', 'ry'].map((name) => shape.getAttribute(name)));
    expect(read()).toEqual([
      ['0', '0', '100', '40', '5', '5'],
      ['1900', '260', '100', '40', '5', '5'],
    ]);
    await move('a', 30, 40);
    expect(read()[0]).toEqual(['30', '40', '100', '40', '5', '5']);
    await set(() => {
      component.nodes.update(([, ...nodes]) => [testNode('group', 100, 100), ...nodes]);
      component.nodes.update((nodes) => [...nodes, testNode('child', 5, 6, { parentId: 'group' })]);
    });
    expect(read().at(-1)?.slice(0, 2)).toEqual(['105', '106']);
  });

  it('covers the nodes and the viewport, with a hole where the viewport is', async () => {
    const { mask, set, viewBox, viewport } = await setup();
    expect(viewBox()).toBe('-50 -500 2100 1600');
    expect(mask()).toBe('M-100,-550h2200v1700h-2200z M0,0h800v600h-800z');
    await set(() => {
      viewport.set({ x: -400, y: 100, zoom: 2 });
    });
    expect(mask()).toContain('M200,-50h400v300h-400z');
  });

  it('names itself for assistive technology', async () => {
    const { component, element, host, set } = await setup([
      provideWireloom(withMessages({ 'minimap.ariaLabel': 'Karte' })),
    ]);
    const svg = element('wl-minimap svg');
    expect(element('wl-minimap title').textContent).toBe('Karte');
    expect(element('wl-minimap title').id).toBe('angular-flow__minimap-desc-f');
    expect(svg.getAttribute('aria-labelledby')).toBe('angular-flow__minimap-desc-f');
    await set(() => {
      component.ariaLabel.set('The plan');
    });
    expect(element('wl-minimap title').textContent).toBe('The plan');
    await set(() => {
      component.ariaLabel.set(null);
    });
    expect(host.querySelector('wl-minimap title')).toBeNull();
    expect(svg.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('has an id of its own for the title of each minimap of a flow', async () => {
    const { component, element, set } = await setup();
    await set(() => {
      component.second.set(true);
    });
    const [first, second] = ['.mine', '#second'].map((minimap) => ({
      title: element(`${minimap} title`).id,
      label: element(`${minimap} svg`).getAttribute('aria-labelledby'),
    }));
    expect(first).toEqual({ title: 'angular-flow__minimap-desc-f', label: 'angular-flow__minimap-desc-f' });
    expect(second).toEqual({ title: 'angular-flow__minimap-desc-f-2', label: 'angular-flow__minimap-desc-f-2' });
  });
});

describe('the look of <wl-minimap>', () => {
  it.each([
    ['as it is', []],
    ['with provideCssVarNamespacing()', [provideCssVarNamespacing('app')]],
  ])('is written to the custom properties of upstream, %s', async (_, providers) => {
    const { component, element, minimap, set } = await setup(providers);
    const read = () => [
      ...['background-color', 'mask-background-color', 'mask-stroke-color'].map((name) =>
        minimap().style.getPropertyValue(`--xy-minimap-${name}-props`),
      ),
      ...['background-color', 'stroke-color', 'stroke-width'].map((name) =>
        minimap().style.getPropertyValue(`--xy-minimap-node-${name}-props`),
      ),
      element('.angular-flow__minimap-mask').style.getPropertyValue('--xy-minimap-mask-stroke-width-props'),
    ];
    expect(read()).toEqual(['', '', '', '', '', '', '']);
    await set(() => {
      component.bgColor.set('red');
      component.maskColor.set('green');
      component.maskStrokeColor.set('blue');
      component.maskStrokeWidth.set(3);
      component.nodeColor.set('pink');
      component.nodeStrokeColor.set('gold');
      component.nodeStrokeWidth.set(4);
    });
    // The border of the mask is as wide on the screen as it says: ten flow units are a pixel.
    expect(read()).toEqual(['red', 'green', 'blue', 'pink', 'gold', '4', '30']);
  });

  it('takes a colour and a class for each node from a function', async () => {
    const { component, minimap, set, shapes } = await setup();
    await set(() => {
      component.nodeColor.set((node) => (node.id === 'a' ? 'red' : ''));
      component.nodeStrokeColor.set(({ id }) => (id === 'a' ? 'blue' : 'green'));
      component.nodeClass.set(({ id }) => `is-${id} it`);
      component.nodeStrokeWidth.set(7);
    });
    const [a, b] = shapes();
    expect([a?.style.fill, a?.style.stroke, a?.style.strokeWidth]).toEqual(['red', 'blue', '7']);
    // Without a colour of its own a node has the background of its style, as upstream.
    expect([b?.style.fill, b?.style.stroke]).toEqual(['rgb(1, 2, 3)', 'green']);
    expect([...(a?.classList ?? [])].sort()).toEqual(['angular-flow__minimap-node', 'is-a', 'it']);
    expect(minimap().style.getPropertyValue('--xy-minimap-node-background-color-props')).toBe('');
  });

  it('marks the selected nodes', async () => {
    const { component, set, shapes } = await setup();
    const selected = () => shapes().map(({ classList }) => classList.contains('selected'));
    expect(selected()).toEqual([false, true]);
    await set(() => {
      component.nodes.update((nodes) => nodes.map((node) => ({ ...node, selected: node.id === 'a' })));
    });
    expect(selected()).toEqual([true, false]);
  });
});

describe('panning on <wl-minimap>', () => {
  it('is off by default, and the canvas does not move either', async () => {
    const { drag, minimap, shapes, viewport, wheel } = await setup();
    drag(minimap(), [[10, 10]]);
    drag(shapes()[0] as Element, [[10, 10]]);
    // The page does not scroll or zoom under the pointer, as upstream.
    expect(wheel(minimap(), 100).defaultPrevented).toBe(true);
    expect(wheel(shapes()[0] as Element, 100, { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('moves the viewport by the pointer times the scale of the minimap, on a node too', async () => {
    const { component, drag, minimap, set, shapes, viewport } = await setup();
    await set(() => {
      component.pannable.set(true);
    });
    drag(minimap(), [
      [10, 2],
      [20, 5],
    ]);
    expect(viewport()).toEqual({ x: -200, y: -50, zoom: 1 });
    drag(shapes()[0] as Element, [[-20, -5]]);
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(component.events).toEqual([]);
    await set(() => {
      viewport.set({ x: 0, y: 0, zoom: 2 });
      component.inversePan.set(true);
    });
    drag(minimap(), [[10, 0]]);
    expect(viewport()).toEqual({ x: 200, y: 0, zoom: 2 });
  });

  it('stays inside the translate extent', async () => {
    const { component, drag, minimap, set, viewport } = await setup();
    await set(() => {
      component.pannable.set(true);
      component.extent.set([
        [0, 0],
        [1000, 1000],
      ]);
    });
    drag(minimap(), [[90, 1]]);
    expect(viewport()).toEqual({ x: -200, y: -10, zoom: 1 });
  });

  it('is for the primary button without the control key, and ends with the input', async () => {
    const { component, drag, minimap, set, viewport } = await setup();
    await set(() => {
      component.pannable.set(true);
    });
    drag(minimap(), [[10, 10]], { button: 2 });
    drag(minimap(), [[10, 10]], { ctrlKey: true });
    expect(viewport().x).toBe(0);
    await set(() => {
      component.pannable.set(false);
    });
    drag(minimap(), [[10, 10]]);
    expect(viewport().x).toBe(0);
  });

  it('keeps what has been moved when the drag is taken away', async () => {
    const { component, fire, minimap, set, viewport } = await setup();
    await set(() => {
      component.pannable.set(true);
    });
    fire('pointerdown', minimap(), 0, 0);
    fire('pointermove', minimap(), 10, 0);
    fire('pointercancel', minimap(), 10, 0);
    fire('pointermove', minimap(), 90, 0);
    expect(viewport().x).toBe(-100);
  });

  it('adds up in a controlled flow that answers late', async () => {
    @Component({
      imports: [MiniMap, Wireloom],
      template: `<wire-loom controlled [viewport]="viewport()" (move)="seen.push($event.viewport.x)"
        ><wl-minimap pannable
      /></wire-loom>`,
    })
    class Controlled {
      readonly viewport = signal<Viewport>({ x: 0, y: 0, zoom: 1 });
      readonly seen: number[] = [];
      readonly state = viewChild.required(WlFlow, { read: ViewportState });
    }
    const { component, element, fixture } = await render(Controlled);
    component.state().setSize(size);
    await fixture.whenStable();
    const minimap = element('wl-minimap');
    const fire = (type: string, clientX: number) =>
      minimap.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, buttons: 1, pointerId: 1 }));
    fire('pointerdown', 0);
    fire('pointermove', 10);
    fire('pointermove', 20);
    // Without nodes the minimap has four flow units per pixel.
    expect(component.seen).toEqual([-40, -80]);
    expect(component.state().viewport().x).toBe(0);
    component.viewport.set({ x: -80, y: 0, zoom: 1 });
    await fixture.whenStable();
    fire('pointermove', 30);
    expect(component.seen.at(-1)).toBeLessThan(-80);
  });
});

describe('zooming on <wl-minimap>', () => {
  it('zooms around the centre by the wheel and the step, up to the limits', async () => {
    const { component, minimap, set, shapes, viewport, wheel } = await setup();
    await set(() => {
      component.zoomable.set(true);
    });
    expect(wheel(minimap(), -100).defaultPrevented).toBe(true);
    const zoom = 2 ** 0.2;
    expect(viewport().zoom).toBeCloseTo(zoom, 12);
    expect(viewport().x).toBeCloseTo(400 - 400 * zoom, 9);
    await set(() => {
      component.zoomStep.set(100);
    });
    wheel(shapes()[0] as Element, -100);
    expect(viewport().zoom).toBe(2);
    expect(wheel(minimap(), -100).defaultPrevented).toBe(true);
    expect(viewport().zoom).toBe(2);
    await set(() => {
      component.zoomable.set(false);
    });
    expect(wheel(minimap(), 100).defaultPrevented).toBe(true);
    expect(viewport().zoom).toBe(2);
  });
});

describe('the gestures of <wl-minimap>', () => {
  it('are registered while a minimap needs them, once for several', async () => {
    const { component, set } = await setup();
    const input = component.input();
    const names: string[] = [];
    const add = input.addGesture.bind(input);
    vi.spyOn(input, 'addGesture').mockImplementation((gesture) => {
      names.push(gesture.name);
      const remove = add(gesture);
      return () => {
        names.splice(names.indexOf(gesture.name), 1);
        remove();
      };
    });
    await set(() => {
      component.shown.set(false);
    });
    await set(() => {
      component.shown.set(true);
    });
    // The wheel is taken in any case.
    expect(names).toEqual(['minimap-zoom']);
    await set(() => {
      component.pannable.set(true);
    });
    expect(names).toEqual(['minimap-zoom', 'minimap-pan']);
    await set(() => {
      component.second.set(true);
    });
    expect(names).toEqual(['minimap-zoom', 'minimap-pan']);
    await set(() => {
      component.shown.set(false);
    });
    expect(names).toEqual(['minimap-zoom', 'minimap-pan']);
    await set(() => {
      component.second.set(false);
    });
    expect(names).toEqual([]);
  });

  it('use the scale of the minimap under the pointer', async () => {
    const { component, drag, element, minimap, set, viewport } = await setup();
    await set(() => {
      component.pannable.set(true);
      component.second.set(true);
    });
    drag(element('#second'), [[1, 0]]);
    expect(viewport().x).toBe(-20);
    drag(minimap(), [[-1, 0]]);
    expect(viewport().x).toBe(-10);
    element('#second .angular-flow__minimap-node').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(component.events).toEqual(['second']);
  });

  it('can be replaced and removed by the application', async () => {
    const seen: string[] = [];
    class Mine implements FlowGesture {
      readonly name = 'minimap-pan';
      readonly priority = gesturePriorities['minimap-pan'];
      recognize(): null {
        seen.push('mine');
        return null;
      }
    }
    const { component, drag, minimap, set, viewport, wheel } = await setup([
      provideWireloom(withGestures(Mine, { remove: 'minimap-zoom' })),
    ]);
    await set(() => {
      component.pannable.set(true);
      component.zoomable.set(true);
    });
    drag(minimap(), [[10, 10]]);
    wheel(minimap(), 100);
    expect(seen).toEqual(['mine']);
    expect(viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe('the events of <wl-minimap>', () => {
  it('tell the node, and the place in the flow of a click', async () => {
    const { component, element, fire, shapes } = await setup();
    vi.spyOn(element('wl-minimap svg'), 'getBoundingClientRect').mockReturnValue(new DOMRect(1000, 500, 200, 150));
    const [a] = shapes() as Element[] as [Element];
    fire('click', a, 1100, 575);
    // The middle of the minimap is the middle of what it covers.
    expect(component.clicks.map(({ position }) => position)).toEqual([{ x: 1000, y: 300 }]);
    fire('click', element('wl-minimap svg'), 1100, 575);
    expect(component.events.splice(0)).toEqual(['click a', 'minimap', 'minimap']);
    fire('dblclick', a, 0, 0);
    expect(component.events.splice(0)).toEqual(['double a']);
  });

  it('tell where the pointer enters, moves and leaves', async () => {
    const { component, fire, minimap, shapes } = await setup();
    const [a, b] = shapes() as Element[] as [Element, Element];
    fire('pointermove', a, 0, 0, { buttons: 0 });
    fire('pointermove', a, 1, 0, { buttons: 0 });
    fire('pointermove', b, 2, 0, { buttons: 0 });
    fire('pointermove', minimap(), 3, 0, { buttons: 0 });
    expect(component.events).toEqual(['enter a', 'move a', 'move a', 'leave a', 'enter b', 'move b', 'leave b']);
  });
});

@Component({
  selector: 'g[appShape]',
  template: `{{ renders.count(id()) }}
    <svg:circle [attr.cx]="x()" [attr.r]="width() / 2" [class.on]="selected()" />`,
})
class Shape {
  protected readonly renders = renders;
  readonly id = input.required<string>();
  readonly x = input.required<number>();
  readonly width = input.required<number>();
  readonly selected = input(false);
  /** Not a property of a node: it is left alone. */
  readonly own = input('own');
}

@Component({ selector: 'app-html', template: 'html' })
class Html {}

describe('a node of <wl-minimap> of my own', () => {
  @Component({
    imports: [MiniMap, MiniMapNodeTemplate, Wireloom],
    template: `
      <wire-loom [defaultNodes]="nodes" (flowError)="report($event)">
        <wl-minimap [nodeComponent]="view()" nodeColor="red" [nodeStrokeWidth]="2" nodeClass="c">
          @if (html()) {
            <ng-template wlMiniMapNode><b>html</b></ng-template>
          }
          @if (template()) {
            <ng-template
              wlMiniMapNode
              let-node
              let-props="shapeRendering"
              let-x="x"
              let-color="color"
              let-c="nodeClass"
            >
              <svg:path [attr.d]="'M' + x + ',' + node.position.y" [class]="[color, c, props]" />
            </ng-template>
          }
        </wl-minimap>
      </wire-loom>
    `,
  })
  class Custom {
    readonly nodes = [testNode('a', 0, 5), testNode('b', 200, 6, { selected: true })];
    readonly view = signal<typeof Shape | typeof Html | undefined>(Shape);
    readonly template = signal(false);
    readonly html = signal(false);
    readonly errors: string[] = [];
    protected report({ code, message }: { code: string; message: string }): void {
      this.errors.push([code, /<[^>]+>/.exec(message)?.[0]].join(' '));
    }
  }

  it('is a component, with the inputs it declares, in the SVG namespace', async () => {
    const { component, host } = await render(Custom);
    const circles = [...host.querySelectorAll('wl-minimap circle')];
    expect(circles.map((circle) => [circle.getAttribute('cx'), circle.getAttribute('r'), circle.className])).toEqual([
      ['0', '50', expect.objectContaining({ baseVal: '' })],
      ['200', '50', expect.objectContaining({ baseVal: 'on' })],
    ]);
    for (const element of host.querySelectorAll('wl-minimap svg *')) expect(element.namespaceURI).toBe(SVG);
    expect(host.querySelector('.angular-flow__minimap-node')).toBeNull();
    expect(component.errors).toEqual([]);
  });

  it('is a template, which wins over the component and gets the same', async () => {
    const { component, fixture, host } = await render(Custom);
    component.template.set(true);
    await fixture.whenStable();
    const paths = [...host.querySelectorAll('wl-minimap g > path')];
    expect(paths.map((path) => path.getAttribute('d'))).toEqual(['M0,5', 'M200,6']);
    expect([...(paths[0]?.classList ?? [])].sort()).toEqual(['c', 'crispEdges', 'red']);
    for (const element of host.querySelectorAll('wl-minimap svg *')) expect(element.namespaceURI).toBe(SVG);
    expect(host.querySelector('wl-minimap circle')).toBeNull();
  });

  it('is reported when it is not SVG', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { component, fixture } = await render(Custom);
    component.view.set(Html);
    await fixture.whenStable();
    expect(component.errors.splice(0)).toEqual(['wrong-namespace <app-html>']);
    component.html.set(true);
    await fixture.whenStable();
    expect(component.errors).toEqual(['wrong-namespace <b>']);
    warn.mockRestore();
  });
});

describe('what runs again', () => {
  it('is the mask while the flow is panned, and one shape when a node moves', async () => {
    const { component, minimap, move, set, viewport } = await setup();
    await set(() => {
      component.maskStrokeWidth.set(2);
    });
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => changes.push(...records));
    observer.observe(minimap(), { attributes: true, childList: true, characterData: true, subtree: true });
    const take = () => {
      changes.push(...observer.takeRecords());
      return changes.splice(0).map(({ target, attributeName }) => `${target.nodeName} ${String(attributeName)}`);
    };
    await set(() => {
      viewport.set({ x: -5, y: 0, zoom: 1 });
    });
    expect(take()).toEqual(['path d']);
    await move('a', 300, 100);
    // The bounds change with it, so the picture and the width of the line around the mask do as well.
    expect(take().sort()).toEqual(['path d', 'path style', 'rect x', 'rect y', 'svg viewBox']);
    expect(take()).toEqual([]);
    observer.disconnect();
  });

  it('is not the view around the minimap', async () => {
    @Component({
      imports: [MiniMap, Wireloom],
      template: `<wire-loom><wl-minimap [maskStrokeWidth]="2" /></wire-loom>{{ renders.count('around') }}`,
    })
    class Around {
      protected readonly renders = renders;
      readonly state = viewChild.required(WlFlow, { read: ViewportState });
    }
    const { component, element, fixture } = await render(Around);
    component.state().setSize(size);
    await fixture.whenStable();
    renders.take();
    void component.state().setViewport({ x: 0, y: 0, zoom: 0.5 });
    await fixture.whenStable();
    const mask = element('.angular-flow__minimap-mask');
    expect(mask.style.getPropertyValue('--xy-minimap-mask-stroke-width-props')).toBe('16');
    expect(renders.take()).toEqual({});
  });
});

describe('<wl-minimap> on the server', () => {
  const HAS_MAP = new InjectionToken<boolean>('has map');

  @Component({
    selector: 'app-root',
    imports: [MiniMap, Wireloom],
    template: `<wire-loom id="s" [nodes]="nodes" width="800" height="600">
      @if (hasMap) {
        <wl-minimap pannable zoomable />
      }
    </wire-loom>`,
  })
  class ServerPage {
    protected readonly nodes = [testNode('a', 0, 0), testNode('b', 300, 200, { selected: true })];
    protected readonly hasMap = inject(HAS_MAP);
  }

  /** The page, and what listeners it asks for. */
  async function page(hasMap: boolean) {
    const asked: string[] = [];
    const nothing = () => undefined;
    const input = fake(InputPipeline, {
      attach: () => nothing,
      onTarget: (kind, type) => {
        asked.push(`${kind} ${type}`);
        return nothing;
      },
      onKey: () => nothing,
      onFocus: () => nothing,
    });
    const html = await renderOnServer(ServerPage, [
      { provide: HAS_MAP, useValue: hasMap },
      { provide: FLOW_OVERRIDES, useValue: [{ provide: InputPipeline, useValue: input }] },
    ]);
    return { html, asked: asked.sort() };
  }

  it('is in the HTML and attaches nothing', async () => {
    // The features of the flow listen without it too. A gesture would fail: the fake has none.
    const { html, asked } = await page(true);
    expect(asked).toContain('node click');
    expect(asked).toEqual((await page(false)).asked);
    expect(html).toContain('<title id="angular-flow__minimap-desc-s">Mini Map</title>');
    expect(html.match(/<rect/g)).toHaveLength(2);
    expect(html).toMatch(/<rect[^>]* shape-rendering="crispEdges"/);
    expect(html).toMatch(/viewBox="-?[\d.]+ -?[\d.]+ [\d.]+ [\d.]+"/);
    expect(html).toMatch(/angular-flow__minimap-mask"[^>]* d="M/);
  });

  it('schedules nothing: a flow with it asks for as many timers and listeners as one without', async () => {
    const asked = async (hasMap: boolean): Promise<Record<string, number>> => {
      const names = ['setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame'] as const;
      const spies = [
        ...names.map((name) => vi.spyOn(globalThis, name)),
        vi.spyOn(EventTarget.prototype, 'addEventListener'),
      ];
      try {
        await renderOnServer(ServerPage, [{ provide: HAS_MAP, useValue: hasMap }]);
        return Object.fromEntries(
          [...names, 'addEventListener'].map((name, i) => [name, spies[i]?.mock.calls.length ?? 0]),
        );
      } finally {
        vi.restoreAllMocks();
      }
    };
    // The first render of the process sets up what every later one finds.
    await asked(false);
    expect(await asked(true)).toEqual(await asked(false));
  });
});

describe('the corners of <wl-minimap>', () => {
  @Component({
    selector: 'app-root',
    imports: [MiniMap, Wireloom],
    template: `<wire-loom [nodes]="nodes" width="800" height="600">
      <wl-minimap [nodeBorderRadius]="nodeRadius()" [maskBorderRadius]="maskRadius()" />
    </wire-loom>`,
  })
  class Corners {
    protected readonly nodes = [testNode('a', 0, 0), testNode('b', 1900, 260)];
    readonly nodeRadius = signal(5);
    readonly maskRadius = signal(0);
  }

  it('rounds the nodes by nodeBorderRadius and the hole of the mask by maskBorderRadius', async () => {
    const { component, fixture, host, element } = await render(Corners);
    await fixture.whenStable();
    const radii = () =>
      [...host.querySelectorAll('.angular-flow__minimap-node')].map((node) => node.getAttribute('rx'));
    const mask = () => element('.angular-flow__minimap-mask').getAttribute('d') ?? '';
    expect(radii()).toEqual(['5', '5']);
    expect(mask()).not.toMatch(/a[\d.]+,/);
    component.nodeRadius.set(12);
    component.maskRadius.set(20);
    await fixture.whenStable();
    expect(radii()).toEqual(['12', '12']);
    expect(mask().match(/a20,20 0 0 1 /g)).toHaveLength(4);
  });
});
