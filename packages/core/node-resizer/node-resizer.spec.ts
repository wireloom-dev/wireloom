import { Component, Injector, input, signal, viewChild } from '@angular/core';
import type { Node, ResizeControlVariant, StyleDeclarations } from '@wireloom/kernel';
import {
  ElementRegistry,
  InputPipeline,
  NodesState,
  ViewportState,
  type ResizeControlDirection,
  type ShouldResize,
} from '@wireloom/primitives';
import { FakeClock, SampleDriver, render, renderOnServer, testNode } from '../../primitives/src/lib/testing-internal';
import { Wireloom } from '@wireloom/core';
import { NodeResizeControl, NodeResizer } from './public-api';

@Component({
  selector: 'app-task',
  imports: [NodeResizer],
  template: `<wl-node-resizer [isVisible]="data()['show'] !== false" />`,
})
class Task {
  readonly data = input.required<Record<string, unknown>>();
}

/** Every optional input bound to `undefined`, as a binding to missing data does. */
@Component({
  selector: 'app-unset',
  imports: [NodeResizeControl, NodeResizer, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes">
      <wl-node-resizer
        nodeId="plain"
        [isVisible]="unset"
        [autoScale]="unset"
        [keepAspectRatio]="unset"
        [minWidth]="unset"
        [minHeight]="unset"
        [maxWidth]="unset"
        [maxHeight]="unset"
      />
      <wl-node-resize-control
        nodeId="plain"
        class="single"
        [variant]="unset"
        [autoScale]="unset"
        [minWidth]="unset"
        [minHeight]="unset"
        [maxWidth]="unset"
        [maxHeight]="unset"
      />
    </wire-loom>
  `,
})
class Unset {
  readonly unset = undefined;
  readonly nodes = signal<Node[]>([testNode('plain', 0, 0)]);
  readonly control = viewChild.required(NodeResizeControl);
  readonly resizer = viewChild.required(NodeResizer);
}

@Component({
  selector: 'app-root',
  imports: [NodeResizeControl, NodeResizer, Wireloom],
  template: `
    <wire-loom [(nodes)]="nodes" [nodeTypes]="{ task: Task }">
      @if (resizer()) {
        <wl-node-resizer
          nodeId="plain"
          [color]="color()"
          handleClass="mine"
          [handleStyle]="handleStyle()"
          lineClass="own"
          [lineStyle]="lineStyle()"
          minWidth="50"
          minHeight="30"
          maxWidth="150"
          maxHeight="90"
          [keepAspectRatio]="ratio()"
          [autoScale]="autoScale()"
          [resizeDirection]="direction()"
          [shouldResize]="veto()"
          (resizeStart)="log.push('start')"
          (resize)="log.push('resize ' + $event.params.direction)"
          (resizeEnd)="log.push('end ' + $event.params.width)"
        />
      }
      @if (control()) {
        <wl-node-resize-control nodeId="plain" [variant]="variant()" [color]="color()" class="single"
          ><b>icon</b></wl-node-resize-control
        >
      }
    </wire-loom>
  `,
})
class Page {
  protected readonly Task = Task;
  readonly nodes = signal<Node[]>([testNode('plain', 0, 0), testNode('task', 300, 0, { type: 'task' })]);
  readonly resizer = signal(false);
  readonly control = signal(false);
  readonly variant = signal<ResizeControlVariant>('handle');
  readonly color = signal<string | undefined>(undefined);
  readonly handleStyle = signal<StyleDeclarations | undefined>(undefined);
  readonly lineStyle = signal<StyleDeclarations | undefined>(undefined);
  readonly ratio = signal(false);
  readonly autoScale = signal(true);
  readonly direction = signal<ResizeControlDirection | undefined>(undefined);
  readonly veto = signal<ShouldResize | undefined>(undefined);
  readonly log: string[] = [];
  readonly injector = viewChild.required(Wireloom, { read: Injector });
}

const lines = ['top', 'right', 'bottom', 'left'];
const handles = ['top left', 'top right', 'bottom left', 'bottom right'];

async function page(change: (component: Page) => void = () => undefined) {
  const rendered = await render(Page);
  const { component, fixture, host } = rendered;
  const set = async (update: (component: Page) => void) => {
    update(component);
    await fixture.whenStable();
  };
  await set(change);
  const injector = component.injector();
  const state = injector.get(NodesState);
  // There is no layout to measure here.
  state.setMeasurements(component.nodes().map(({ id }) => ({ id, dimensions: { width: 100, height: 40 } })));
  await fixture.whenStable();
  const driver = new SampleDriver(injector.get(InputPipeline), new FakeClock());
  const within = (scope: string) => [
    ...(host.querySelector(scope)?.querySelectorAll<HTMLElement>('.angular-flow__resize-control') ?? []),
  ];
  const drag = (control: Element, x: number, y: number) => {
    const path: Element[] = [];
    for (let at: Element | null = control; at; at = at.parentElement) path.push(at);
    const target = injector.get(ElementRegistry).resolve(path, host);
    driver.drag({ x: 0, y: 0 }, { x, y }, target);
  };
  const size = (id: string) => {
    const { position, width, height } = component.nodes().find((node) => node.id === id) ?? {};
    return [position?.x, position?.y, width, height];
  };
  return { ...rendered, set, injector, within, drag, size };
}

const outside = 'wl-node-resizer:not(app-task *)';
const placeOf = (control: Element) =>
  ['top', 'bottom', 'left', 'right'].filter((side) => control.classList.contains(side)).join(' ');

describe('<wl-node-resizer>', () => {
  it('has four lines on the sides and four handles on the corners, or nothing', async () => {
    const { component, set, within } = await page();
    const controls = within('app-task');
    const of = (variant: string) => controls.filter((control) => control.classList.contains(variant)).map(placeOf);
    expect(of('line')).toEqual(lines);
    expect(of('handle')).toEqual(handles);
    expect(controls.every((control) => control.classList.contains('nodrag'))).toBe(true);
    await set(() => {
      component.nodes.update((nodes) => nodes.map((node) => ({ ...node, data: { show: false } })));
    });
    expect(within('app-task')).toEqual([]);
  });

  it.each([
    ['top', [0, -12, 100, 52]],
    ['right', [0, 0, 116, 40]],
    ['bottom', [0, 0, 100, 28]],
    ['left', [16, 0, 84, 40]],
    ['top left', [16, -12, 84, 52]],
    ['top right', [0, -12, 116, 52]],
    ['bottom left', [16, 0, 84, 28]],
    ['bottom right', [0, 0, 116, 28]],
  ] as const)('resizes the node around it from the %s', async (place, [x, y, width, height]) => {
    const { drag, fixture, size, within } = await page();
    const control = within('app-task').find((element) => placeOf(element) === place);
    if (!control) throw new Error(`There is no control at the ${place}.`);
    drag(control, 16, -12);
    await fixture.whenStable();
    expect(size('task')).toEqual([300 + x, y, width, height]);
    expect(size('plain')).toEqual([0, 0, 100, 40]);
  });

  it('hands its limits to every control and tells its outputs', async () => {
    const { component, drag, fixture, set, size, within } = await page((at) => {
      at.resizer.set(true);
    });
    const corner = () => within(outside).at(-1) ?? document.body;
    drag(corner(), 500, 500);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 150, 90]);
    expect(component.log[0]).toBe('start');
    expect(component.log[1]).toBe('resize 1,1');
    expect(component.log.at(-1)).toBe('end 150');
    drag(corner(), -500, -500);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 50, 30]);

    await set((at) => {
      at.direction.set('vertical');
    });
    drag(corner(), 20, 20);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 50, 50]);

    await set((at) => {
      at.direction.set(undefined);
      at.ratio.set(true);
    });
    drag(corner(), 20, 0);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 70, 70]);

    await set((at) => {
      at.veto.set(() => false);
    });
    drag(corner(), 20, 0);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 70, 70]);
  });

  it('styles its lines and its handles, and lets the colour win', async () => {
    const { set, within } = await page((at) => {
      at.resizer.set(true);
      at.handleStyle.set({ width: 12, backgroundColor: 'red', opacity: 0.5, zIndex: null, '--own': 3 });
      at.lineStyle.set('border-color: red');
    });
    const [line, , , , handle] = within(outside);
    expect([line?.classList.contains('own'), line?.classList.contains('mine')]).toEqual([true, false]);
    expect([handle?.classList.contains('own'), handle?.classList.contains('mine')]).toEqual([false, true]);
    expect([handle?.style.width, handle?.style.opacity, handle?.style.backgroundColor]).toEqual(['12px', '0.5', 'red']);
    expect(handle?.style.getPropertyValue('--own')).toBe('3');
    expect([line?.style.borderColor, line?.style.width]).toEqual(['red', '']);
    await set((at) => {
      at.color.set('blue');
    });
    expect([line?.style.borderColor, line?.style.backgroundColor]).toEqual(['blue', '']);
    expect([handle?.style.borderColor, handle?.style.backgroundColor]).toEqual(['', 'blue']);
  });
});

describe('<wl-node-resize-control>', () => {
  it('takes `undefined` for the default of an input, as the resizer does', async () => {
    const { component, host } = await render(Unset);
    for (const of of [component.resizer(), component.control()]) {
      expect([of.minWidth(), of.minHeight()]).toEqual([10, 10]);
      expect([of.maxWidth(), of.maxHeight()]).toEqual([Number.MAX_VALUE, Number.MAX_VALUE]);
      expect(of.autoScale()).toBe(true);
    }
    expect(component.resizer().isVisible()).toBe(true);
    expect(component.resizer().keepAspectRatio()).toBe(false);
    expect(component.control().variant()).toBe('handle');
    expect(host.querySelector('.single')?.classList).toContain('handle');
  });

  it('is a handle at the bottom right or a line at the right, with its content', async () => {
    const { drag, element, fixture, set, size } = await page((at) => {
      at.control.set(true);
      at.color.set('blue');
    });
    const control = element('.single');
    const classes = () => [...control.classList].filter((name) => !/^(angular|wl-|single)/.test(name)).sort();
    expect(control.textContent).toBe('icon');
    expect(classes()).toEqual(['bottom', 'handle', 'nodrag', 'right']);
    expect([control.style.backgroundColor, control.style.borderColor]).toEqual(['blue', '']);
    drag(control, 10, 10);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 110, 50]);
    await set((at) => {
      at.variant.set('line');
    });
    expect(classes()).toEqual(['line', 'nodrag', 'right']);
    expect([control.style.backgroundColor, control.style.borderColor]).toEqual(['', 'blue']);
    drag(control, 10, 10);
    await fixture.whenStable();
    expect(size('plain')).toEqual([0, 0, 120, 50]);
  });

  it('is in the HTML of the server, inside its node', async () => {
    const html = await renderOnServer(Page);
    expect(html.match(/angular-flow__resize-control/g)?.length).toBe(8);
    expect(html).toMatch(/<wl-node-resize-control[^>]*class="[^"]*\bnodrag\b[^"]*"/);
  });

  it('keeps the size of a handle when the flow is zoomed out, unless autoScale is off', async () => {
    const { fixture, injector, set, within } = await page((at) => {
      at.resizer.set(true);
    });
    const scales = () => within(outside).map((control) => control.style.getPropertyValue('scale') || '-');
    const zoom = async (value: number) => {
      void injector.get(ViewportState).setViewport({ x: 0, y: 0, zoom: value });
      await fixture.whenStable();
    };
    await zoom(0.5);
    expect(scales()).toEqual(['-', '-', '-', '-', '2', '2', '2', '2']);
    await zoom(2);
    expect(scales().slice(4)).toEqual(['1', '1', '1', '1']);
    await zoom(0.5);
    await set((at) => {
      at.autoScale.set(false);
    });
    expect(scales()).toEqual(Array(8).fill('-'));
  });
});
