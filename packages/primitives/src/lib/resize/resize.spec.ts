// The gesture `resize` and `wlResizeControl`, with samples instead of a browser.
import { Component, Injector, inject, signal, viewChild } from '@angular/core';
import type { CommittedTransaction, ControlPosition, Node, NodeChange } from '@wireloom/kernel';
import { provideWireloom, withGestures, withResizeModifiers } from '../config';
import {
  ElementRegistry,
  FlowEvents,
  FlowTransactions,
  InputPipeline,
  InteractionState,
  NodesState,
  ViewportState,
} from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { FakeClock, SampleDriver, nestedNodes, render, renderOnServer, testNode } from '../testing-internal';
import type { FlowGesture } from '../types';
import { WlResizeControl, type ResizeEvent, type ShouldResize } from './index';

const positions: readonly ControlPosition[] = [
  'top',
  'right',
  'bottom',
  'left',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];

@Component({
  selector: 'app-root',
  imports: [ShownNodes, WlFlow, WlNodeView, WlResizeControl],
  template: `
    <div
      wlFlow
      [(appNodes)]="nodes"
      [snapToGrid]="snap()"
      [snapGrid]="[20, 20]"
      [controlled]="controlled()"
      (nodeChanges)="changes.push($event.toArray())"
      (nodeClick)="log.push('click ' + $event.node.id)"
    >
      @for (node of nodes(); track node.id) {
        <section wlNodeView [id]="node.id" [attr.id]="node.id">
          @if (controls()) {
            @for (position of positions; track position) {
              <i
                wlResizeControl
                [id]="node.id + ' ' + position"
                [position]="position"
                [minWidth]="minWidth()"
                [maxWidth]="maxWidth()"
                [keepAspectRatio]="ratio()"
                [resizeDirection]="direction()"
                [shouldResize]="veto()"
                (resizeStart)="hear('start', $event)"
                (resize)="hear('resize', $event)"
                (resizeEnd)="hear('end', $event)"
              ></i>
            }
          }
        </section>
      }
      <u wlResizeControl nodeId="free" id="outside"></u>
      <u wlResizeControl id="lost"></u>
    </div>
  `,
})
class Page {
  protected readonly positions = positions;
  readonly nodes = signal<readonly Node[]>([testNode('free', 100, 100)]);
  readonly controls = signal(true);
  readonly controlled = signal(false);
  readonly snap = signal(false);
  readonly minWidth = signal(10);
  readonly maxWidth = signal(1000);
  readonly ratio = signal(false);
  readonly direction = signal<'horizontal' | 'vertical' | undefined>(undefined);
  readonly veto = signal<ShouldResize | undefined>(undefined);
  readonly injector = viewChild.required(WlFlow, { read: Injector });
  readonly changes: NodeChange[][] = [];
  readonly log: string[] = [];
  readonly events: MouseEvent[] = [];
  hear(name: string, { event, params }: ResizeEvent): void {
    this.events.push(event);
    this.log.push(`${name} ${Object.values(params).join(' ')}`);
  }
}

async function page(nodes?: readonly Node[], providers: Parameters<typeof render>[1] = []) {
  const rendered = await render(Page, providers);
  const { component, element, fixture, host } = rendered;
  if (nodes) component.nodes.set(nodes);
  await fixture.whenStable();
  const injector = component.injector();
  const root = element('[wlFlow]');
  const input = new SampleDriver(injector.get(InputPipeline), new FakeClock());
  /** What a press on a control hits, as the registry finds it. */
  const on = (id: string) => {
    const path: Element[] = [];
    for (let at = host.querySelector(`[id="${id}"]`); at; at = at.parentElement) path.push(at);
    return injector.get(ElementRegistry).resolve(path, root);
  };
  const state = injector.get(NodesState);
  // There is no layout to measure here.
  state.setMeasurements(
    component.nodes().map(({ id, width = 0, height = 0 }) => ({ id, dimensions: { width, height } })),
  );
  await fixture.whenStable();
  const rect = (id: string) => {
    const geometry = state.geometry(id);
    return geometry && [...Object.values(geometry.positionAbsolute), ...Object.values(geometry.dimensions)];
  };
  const committed: CommittedTransaction[] = [];
  injector.get(FlowEvents).on('transaction', (transaction) => committed.push(transaction));
  component.changes.length = 0;
  /** Presses a control and moves it, without letting go. */
  const pull = (id: string, x: number, y: number) => {
    input.down({ x: 500, y: 500 }, on(id));
    input.move({ x: 500 + x / 2, y: 500 + y / 2 });
    input.move({ x: 500 + x, y: 500 + y });
  };
  const drag = (id: string, x: number, y: number) => {
    pull(id, x, y);
    input.up();
  };
  return { ...rendered, injector, input, on, rect, committed, pull, drag, state };
}

describe('a resize', () => {
  it.each([
    ['top', [100, 90, 100, 50]],
    ['right', [100, 100, 80, 40]],
    ['bottom', [100, 100, 100, 30]],
    ['left', [80, 100, 120, 40]],
    ['top-left', [80, 90, 120, 50]],
    ['top-right', [100, 90, 80, 50]],
    ['bottom-left', [80, 100, 120, 30]],
    ['bottom-right', [100, 100, 80, 30]],
  ] as const)('from the %s moves the sides the control stands for', async (position, expected) => {
    const { drag, rect } = await page();
    drag(`free ${position}`, -20, -10);
    expect(rect('free')).toEqual(expected);
  });

  it('tells the outputs of its control, and says in the changes whether it goes on', async () => {
    const { component, drag } = await page();
    drag('free left', -20, 0);
    expect(component.log).toEqual([
      'start 100 100 100 40',
      'resize 90 100 110 40 -1,0',
      'resize 80 100 120 40 -1,0',
      'end 80 100 120 40',
    ]);
    expect(component.events.map(({ type }) => type)).toEqual(['down', 'move', 'move', 'up']);
    const resizing = component.changes.map((changes) =>
      changes.flatMap((change) => (change.type === 'dimensions' ? [change.resizing] : [])),
    );
    expect(resizing).toEqual([[true], [true], [false]]);
    expect(component.nodes()[0]).toMatchObject({ position: { x: 80, y: 100 }, width: 120, height: 40 });
  });

  it('goes through the modifiers of the flow, which may inject, before the limits of the control', async () => {
    const snap = withResizeModifiers((rect) => {
      const isThere = inject(NodesState).node('free') !== undefined;
      return { ...rect, width: isThere && rect.width > 115 ? 133 : rect.width };
    });
    const { component, drag, fixture, rect } = await page(undefined, [provideWireloom(snap)]);
    drag('free right', 20, 0);
    expect(rect('free')).toEqual([100, 100, 133, 40]);
    expect(component.log.slice(-2)).toEqual(['resize 100 100 133 40 1,0', 'end 100 100 133 40']);
    component.maxWidth.set(130);
    await fixture.whenStable();
    drag('free right', 20, 0);
    expect(component.log.at(-1)).toBe('end 100 100 130 40');
  });

  it('is one transaction of the user, and its inverse restores everything', async () => {
    const { component, committed, drag, injector } = await page(nestedNodes());
    const before = component.nodes();
    drag('group top-left', 15, 12);
    expect(committed.map(({ meta }) => meta)).toEqual([{ origin: 'user', label: 'resize', gesture: 'resize' }]);
    expect(component.nodes()).not.toEqual(before);
    injector.get(FlowTransactions).commit(committed[0]?.inverse ?? {}, { origin: 'history' });
    expect(component.nodes()).toEqual(before);
  });

  it('that is cancelled restores everything and commits nothing', async () => {
    const { component, committed, fixture, input, pull, injector, state } = await page(nestedNodes());
    const before = state.list();
    pull('group top-left', 15, 12);
    expect(state.list()).not.toEqual(before);
    expect(injector.get(InteractionState).active()).toEqual(['resize']);
    input.cancel();
    expect(state.list()).toEqual(before);
    await fixture.whenStable();
    expect(component.nodes()).toEqual(before);
    expect(committed).toEqual([]);
    expect(component.log.at(-1)).toMatch(/^resize/);
    expect(injector.get(InteractionState).active()).toEqual([]);
  });

  it('is cancelled when its control goes', async () => {
    const { component, committed, fixture, input, injector, on, state } = await page();
    const before = state.list();
    // The pipeline follows the elements of a press it has heard itself.
    const control = fixture.nativeElement as HTMLElement;
    const press = (type: string, clientX: number, target: Element | null) =>
      target?.dispatchEvent(
        new PointerEvent(type, { bubbles: true, composed: true, pointerId: 1, buttons: 1, clientX, clientY: 0 }),
      );
    const grip = control.querySelector('[id="free right"]');
    press('pointerdown', 0, grip);
    expect(on('free right').part.kind).toBe('resize-control');
    input.move({ x: 30, y: 0 });
    expect(state.list()).not.toEqual(before);
    component.controls.set(false);
    await fixture.whenStable();
    expect(injector.get(InteractionState).active()).toEqual([]);
    expect(state.list()).toEqual(before);
    await fixture.whenStable();
    expect(component.nodes()).toEqual(before);
    expect(committed).toEqual([]);
  });

  it('without a movement is told, resizes nothing, and is a click on the node, which selects it', async () => {
    const { component, committed, input, on } = await page();
    const before = component.nodes();
    input.down({ x: 0, y: 0 }, on('free right'));
    expect(component.log).toEqual([]);
    input.up();
    expect(component.log).toEqual(['start 100 100 100 40', 'end 100 100 100 40', 'click free']);
    expect(component.changes).toEqual([[{ id: 'free', type: 'select', selected: true }]]);
    expect(committed).toHaveLength(1);
    expect(component.nodes().map((node) => ({ ...node, selected: undefined }))).toEqual(before);
  });

  it('that changed nothing writes nothing', async () => {
    const { committed, component, drag } = await page();
    drag('free right', 0, 30);
    expect(component.log).toEqual(['start 100 100 100 40', 'end 100 100 100 40']);
    expect(component.changes).toEqual([]);
    expect(committed).toEqual([]);
  });

  it('goes on while the wheel zooms, and counts from the viewport there is then', async () => {
    const { injector, input, pull, rect } = await page();
    pull('free right', 20, 0);
    expect(rect('free')).toEqual([100, 100, 120, 40]);
    input.wheel({ y: -500 }, { x: 520, y: 500 });
    const { x, zoom } = injector.get(ViewportState).viewport();
    expect(zoom).toBeGreaterThan(1);
    expect(rect('free')).toEqual([100, 100, 120, 40]);
    input.move({ x: 540, y: 500 });
    input.up();
    expect(rect('free')?.[2]).toBe(100 + Math.floor((540 - x) / zoom - 500));
  });

  it('is offered to a controlled application, which decides', async () => {
    const { component, committed, drag, fixture } = await page();
    component.controlled.set(true);
    await fixture.whenStable();
    const before = component.nodes();
    drag('free right', 20, 0);
    expect(component.nodes()).toBe(before);
    expect(component.changes.at(-2)).toEqual([
      expect.objectContaining({ type: 'dimensions', resizing: true, dimensions: { width: 120, height: 40 } }),
    ]);
    expect(committed).toEqual([]);
  });

  it('ends quietly when the node is removed', async () => {
    const { component, committed, input, on, state } = await page();
    input.down({ x: 0, y: 0 }, on('outside'));
    input.move({ x: 10, y: 0 });
    state.setNodes([]);
    committed.length = 0;
    input.move({ x: 20, y: 0 });
    input.up();
    expect(component.nodes()).toEqual([]);
    expect(state.ids()).toEqual([]);
  });
});

describe('the limits of a resize', () => {
  it('are the minimum and the maximum', async () => {
    const { component, drag, fixture, rect } = await page();
    component.minWidth.set(60);
    component.maxWidth.set(130);
    await fixture.whenStable();
    drag('free right', -90, 0);
    expect(rect('free')).toEqual([100, 100, 60, 40]);
    drag('free left', -90, 0);
    expect(rect('free')).toEqual([30, 100, 130, 40]);
  });

  it('are 10 and none by default', async () => {
    const { drag, rect } = await page();
    drag('outside', 5000, 5000);
    expect(rect('free')).toEqual([100, 100, 5100, 5040]);
    drag('outside', -9000, -9000);
    expect(rect('free')).toEqual([100, 100, 10, 10]);
  });

  it('are the ratio from the start, the grid and one direction', async () => {
    const { component, drag, fixture, rect } = await page();
    component.ratio.set(true);
    await fixture.whenStable();
    drag('free bottom-right', 50, 0);
    expect(rect('free')).toEqual([100, 100, 150, 60]);

    component.ratio.set(false);
    component.direction.set('horizontal');
    await fixture.whenStable();
    drag('free bottom-right', 10, 10);
    expect(rect('free')).toEqual([100, 100, 160, 60]);

    component.direction.set(undefined);
    component.snap.set(true);
    await fixture.whenStable();
    drag('free right', 9, 0);
    expect(rect('free')?.[2]).toBe(160);
    drag('free right', 13, 0);
    expect(rect('free')?.[2]).toBe(180);
  });

  it('are the steps shouldResize refuses', async () => {
    const { component, fixture, input, on, rect } = await page();
    const asked: unknown[] = [];
    component.veto.set((event, params) => {
      asked.push([event.type, params]);
      return params.width <= 120;
    });
    await fixture.whenStable();
    input.down({ x: 0, y: 0 }, on('free right'));
    input.move({ x: 15, y: 0 });
    input.move({ x: 40, y: 0 });
    input.up();
    expect(rect('free')).toEqual([100, 100, 115, 40]);
    expect(asked).toEqual([
      ['move', { x: 100, y: 100, width: 115, height: 40, direction: [1, 0] }],
      ['move', { x: 100, y: 100, width: 140, height: 40, direction: [1, 0] }],
    ]);
    expect(component.log.at(-1)).toBe('end 100 100 115 40');
  });
});

describe('a resize in a nested diagram', () => {
  it('of a parent leaves its children where they are, in the same step', async () => {
    const { component, drag, rect } = await page(nestedNodes());
    const children = ['a', 'a1', 'b'];
    const before = children.map(rect);
    drag('group top-left', -30, -20);
    expect(rect('group')).toEqual([70, 80, 430, 320]);
    expect(children.map(rect)).toEqual(before);
    expect(component.changes[0]?.map(({ type, ...change }) => `${type} ${'id' in change ? change.id : ''}`)).toEqual([
      'position group',
      'dimensions group',
      'position a',
      'position b',
    ]);
  });

  it.each([{ extent: 'parent' as const }, { expandParent: true }])(
    'does not make a parent smaller than a child with %o',
    async (bound) => {
      const { drag, rect } = await page([
        testNode('group', 0, 0, { width: 400, height: 300 }),
        testNode('child', 50, 60, { parentId: 'group', ...bound }),
      ]);
      drag('group bottom-right', -390, -290);
      expect(rect('group')).toEqual([0, 0, 150, 100]);
      drag('group top-left', 140, 90);
      expect(rect('group')).toEqual([50, 60, 100, 40]);
      expect(rect('child')).toEqual([50, 60, 100, 40]);
    },
  );

  it('keeps a child in its extent, or makes the parent grow', async () => {
    const group = testNode('group', 0, 0, { width: 200, height: 200 });
    const { drag, rect } = await page([
      group,
      testNode('bound', 50, 50, { parentId: 'group', extent: 'parent' }),
      testNode('expands', 50, 50, { parentId: 'group', expandParent: true }),
      testNode('area', 500, 0, {
        extent: [
          [450, 0],
          [650, 60],
        ],
      }),
    ]);
    drag('bound bottom-right', 400, 400);
    expect(rect('bound')).toEqual([50, 50, 150, 150]);
    drag('area bottom-right', 400, 400);
    expect(rect('area')).toEqual([500, 0, 150, 60]);
    drag('expands right', 100, 0);
    expect(rect('expands')).toEqual([50, 50, 200, 40]);
    expect(rect('group')).toEqual([0, 0, 250, 200]);
  });
});

describe('wlResizeControl', () => {
  it('is a part of the node around it or of the one it names, at the bottom right by default', async () => {
    const { on } = await page();
    expect(on('free top').part).toMatchObject({ kind: 'resize-control', nodeId: 'free', position: 'top' });
    expect(on('outside').part).toMatchObject({ kind: 'resize-control', nodeId: 'free', position: 'bottom-right' });
  });

  it('starts nothing without a node, with another button or with the control key', async () => {
    const { component, injector, input, on } = await page();
    const active = injector.get(InteractionState).active;
    input.down({ x: 0, y: 0 }, on('lost'));
    input.move({ x: 9, y: 9 });
    expect(active()).toEqual([]);
    input.up();
    input.down({ x: 0, y: 0 }, on('free right'), { button: 2 });
    input.move({ x: 9, y: 9 });
    input.up();
    input.hold({ control: true });
    input.drag({ x: 0, y: 0 }, { x: 9, y: 9 }, on('free right'));
    expect(component.log.filter((entry) => !entry.startsWith('click'))).toEqual([]);
  });

  it('never drags its node nor pans, also when the resize declines the press', async () => {
    const asked: string[] = [];
    class Drag implements FlowGesture {
      readonly name = 'node-drag';
      readonly priority = 1000;
      recognize() {
        asked.push('drag');
        return null;
      }
    }
    const { injector, input, on } = await page(undefined, provideWireloom(withGestures(Drag)));
    input.drag({ x: 0, y: 0 }, { x: 50, y: 50 }, on('free right'));
    input.drag({ x: 0, y: 0 }, { x: 50, y: 50 }, on('lost'));
    expect(asked).toEqual([]);
    expect(injector.get(ViewportState).viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    input.drag({ x: 0, y: 0 }, { x: 5, y: 5 }, on('free'));
    expect(asked).toEqual(['drag']);
  });

  it('has no listener for the pointer, the wheel or a key of its own', async () => {
    const listen = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const { element } = await page();
    const heard = listen.mock.calls.map(([type], call) => [type, listen.mock.contexts[call]] as const);
    listen.mockRestore();
    const input = heard.filter(([type]) => /^(pointer|mouse|touch|wheel|key|click)/.test(type));
    expect(input.some(([, target]) => target === element('[wlFlow]'))).toBe(true);
    expect(input.filter(([, target]) => target instanceof Element && target.matches('.wl-resize-control'))).toEqual([]);
  });

  it('is in the HTML of the server, where it registers and schedules nothing', async () => {
    const html = await renderOnServer(Page);
    expect(html.match(/wl-resize-control/g)?.length).toBe(10);
  });
});
