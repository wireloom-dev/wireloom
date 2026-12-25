// The input of a flow in a real browser, with the mouse, finger, pen and keyboard of the browser
// itself (Chrome DevTools Protocol). Everything about arbitration is in gestures.spec.ts.
import {
  Component,
  DestroyRef,
  Directive,
  ElementRef,
  ViewEncapsulation,
  createComponent,
  inject,
  input,
  runInInjectionContext,
  signal,
  ApplicationRef,
  EnvironmentInjector,
  type Provider,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { cdp } from 'vitest/browser';
import { provideWireloom, withClock, withGestures, withDefaults } from '../config';
import {
  EdgesState,
  ElementRegistry,
  FlowTransactions,
  InputPipeline,
  InteractionState,
  NodesState,
} from '../contracts';
import { WlFlow } from '../flow';
import { FakeClock, FakeEdgesState, FakeNodesState, SampleDriver, targetOf, testNode } from '../testing-internal';
import { FlowScope } from '../scope/flow-scope';
import { FLOW_OVERRIDES } from '../tokens';
import {
  gesturePriorities,
  type FlowGesture,
  type FlowPart,
  type GestureClaim,
  type GestureSession,
  type PointerSample,
  type WheelSample,
} from '../types';
import { injectLazy } from '../utils/inject-lazy';
import { WlNoDrag, WlNoPan } from './index';

let log: string[] = [];
const round = Math.round;
const point = ({ x, y }: { x: number; y: number }): string => `${round(x).toString()},${round(y).toString()}`;

/** Writes the session down, with the place in the flow and what is under the pointer. */
function session(name: string): GestureSession {
  const write = (what: string, sample: PointerSample): void => {
    const { owner, part } = sample.target;
    log.push(`${name} ${what} ${point(sample.container)} ${owner?.id ?? part.kind}`);
  };
  return {
    move: (sample) => {
      write('move', sample);
    },
    end: (sample) => {
      write('end', sample);
    },
    cancel: () => {
      log.push(`${name} cancel`);
    },
  };
}
class Pan implements FlowGesture {
  readonly name = 'pane-pan';
  readonly priority = gesturePriorities['pane-pan'];
  recognize(): GestureClaim {
    return { threshold: { distance: 1 }, start: () => session('pan') };
  }
  wheel(sample: WheelSample): boolean {
    // Or the page would scroll.
    sample.preventDefault();
    log.push('wheel');
    return true;
  }
}
class Drag implements FlowGesture {
  readonly name = 'node-drag';
  readonly priority = gesturePriorities['node-drag'];
  recognize({ target }: PointerSample): GestureClaim | null {
    const { owner } = target;
    return owner?.kind === 'node' ? { threshold: { distance: 1 }, start: () => session(`drag ${owner.id}`) } : null;
  }
}

/** Moves node `a` in a live transaction, with a service it looks up when it needs it. */
class Move implements FlowGesture {
  readonly name = 'move';
  readonly priority = gesturePriorities['node-drag'] + 1;
  private readonly transactions = injectLazy(FlowTransactions);
  recognize(): GestureClaim {
    return {
      threshold: { distance: 1 },
      start: () => {
        const live = this.transactions().begin({ gesture: 'node-drag' });
        return {
          move: ({ flow }) => live.update({ nodeChanges: [{ type: 'position', id: 'a', position: flow }] }),
          end: () => live.commit(),
          cancel: () => {
            log.push(`cancelled, live: ${this.transactions().isLive('a').toString()}`);
            live.rollback();
          },
        };
      },
    };
  }
}

@Directive({ selector: '[appPart]' })
class Part {
  readonly appPart = input.required<FlowPart>();
  constructor() {
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    const remove = inject(ElementRegistry).register(element, () => this.appPart());
    inject(DestroyRef).onDestroy(remove);
  }
}

const styles = `
  .flow { position: relative; width: 400px; height: 300px; overflow: hidden; background: #eee; }
  .pane { position: absolute; inset: 0; touch-action: none; }
  .node { position: absolute; width: 100px; height: 60px; background: #ccc; touch-action: none; user-select: none; }
`;
/** A flow with node `a` at 20,20 and node `b` at 220,20. */
const template = `
  <div wlFlow class="flow" tabindex="-1" #flow="wlFlow">
    <div class="pane" [appPart]="{ kind: 'pane' }"></div>
    @for (id of nodes(); track id; let i = $index) {
      <div class="node" tabindex="0" [style.left.px]="id === 'a' ? 20 : 220" [style.top.px]="20" [appPart]="{ kind: 'node', id }">
        @if (id === 'a') {
          <input style="width: 30px" />
          <button (click)="press()">ok</button>
          <span wlNoDrag wlNoPan>still</span>
        }
      </div>
    }
  </div>
`;
const imports = [WlFlow, Part, WlNoDrag, WlNoPan];

@Directive()
abstract class Page {
  readonly nodes = signal(['a', 'b']);
  press(): void {
    log.push('button');
  }
}
@Component({ selector: 'app-plain', imports, template, styles })
class Plain extends Page {}
@Component({ selector: 'app-shadow', imports, template, styles, encapsulation: ViewEncapsulation.ShadowDom })
class Shadow extends Page {}
@Component({
  selector: 'app-scaled',
  imports: [Plain],
  template: '<div style="transform: translate(30px, 10px) scale(0.5); transform-origin: 0 0"><app-plain /></div>',
})
class Scaled {}
@Component({
  selector: 'app-nested',
  imports: [Plain, WlFlow, Part],
  template: `
    <div wlFlow style="position: relative; width: 600px; height: 500px">
      <div style="position: absolute; inset: 0" [appPart]="{ kind: 'pane' }"></div>
      <div style="position: absolute; padding: 40px; background: #ddd" [appPart]="{ kind: 'node', id: 'host' }">
        <app-plain />
      </div>
    </div>
  `,
})
class Nested {}

let clock: FakeClock;
function providers(...more: Provider[]): Provider[] {
  clock = new FakeClock();
  return [
    provideWireloom(withClock(clock), withGestures(Pan, Drag)),
    {
      provide: FLOW_OVERRIDES,
      multi: false,
      useValue: [
        { provide: NodesState, useClass: FakeNodesState },
        { provide: EdgesState, useClass: FakeEdgesState },
      ],
    },
    ...more,
  ];
}

/** Everything of the page, through shadow roots. */
function find(selector: string, tree: ParentNode = document): HTMLElement {
  const found = [...tree.querySelectorAll<HTMLElement>(selector)];
  for (const host of tree.querySelectorAll('*')) {
    if (host.shadowRoot) found.push(...host.shadowRoot.querySelectorAll<HTMLElement>(selector));
  }
  const [element] = found;
  if (!element) throw new Error(`Nothing matches "${selector}".`);
  return element;
}

async function show(component: typeof Plain | typeof Shadow | typeof Scaled | typeof Nested, ...more: Provider[]) {
  TestBed.configureTestingModule({ providers: providers(...more) });
  const fixture = TestBed.createComponent<unknown>(component);
  await fixture.whenStable();
  const flows = fixture.debugElement.queryAll((debug) => debug.injector.get(WlFlow, null, { self: true }) !== null);
  const services = flows.map(({ injector }) => ({
    pipeline: injector.get(InputPipeline),
    state: injector.get(InteractionState),
    nodes: injector.get(NodesState),
    root: injector.get<ElementRef<HTMLElement>>(ElementRef).nativeElement,
  }));
  const [first] = services;
  if (!first) throw new Error('The page has no flow.');
  first.nodes.setNodes([testNode('a', 20, 20), testNode('b', 220, 20), testNode('host', 0, 0)]);
  return { fixture, services, ...first };
}

/* Input of the browser. Its coordinates are the ones of the outermost page. */
interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}
const protocol = (): Protocol => cdp() as unknown as Protocol;

function toPage(element: Element, x: number, y: number): { x: number; y: number } {
  let place = { x, y };
  let frame = element.ownerDocument.defaultView?.frameElement;
  while (frame) {
    const rect = frame.getBoundingClientRect();
    const scale = rect.width / (frame as HTMLElement).offsetWidth;
    const { clientLeft, clientTop } = frame;
    place = { x: rect.left + (clientLeft + place.x) * scale, y: rect.top + (clientTop + place.y) * scale };
    frame = frame.ownerDocument.defaultView?.frameElement;
  }
  return place;
}

/** A mouse or a pen that moves relative to the corner of an element. */
function hand(element: Element, pointerType: 'mouse' | 'pen' = 'mouse') {
  const { left, top } = element.getBoundingClientRect();
  let held = 0;
  let button = 'none';
  const send = (type: string, x: number, y: number, more: object = {}): Promise<unknown> =>
    protocol().send('Input.dispatchMouseEvent', {
      type,
      ...toPage(element, left + x, top + y),
      pointerType,
      button,
      buttons: held,
      ...more,
    });
  let last = [0, 0] as readonly [number, number];
  return {
    async move(x: number, y: number): Promise<void> {
      last = [x, y];
      await send('mouseMoved', x, y);
    },
    async down(which: 'left' | 'right' = 'left', clickCount = 1): Promise<void> {
      button = which;
      held = which === 'left' ? 1 : 2;
      await send('mousePressed', ...last, { clickCount });
    },
    async up(clickCount = 1): Promise<void> {
      held = 0;
      await send('mouseReleased', ...last, { clickCount });
      button = 'none';
    },
    async drag(from: readonly [number, number], ...path: readonly (readonly [number, number])[]): Promise<void> {
      await this.move(...from);
      await this.down();
      for (const step of path) await this.move(...step);
      await this.up();
    },
    wheel: (deltaY: number) => send('mouseWheel', ...last, { deltaX: 0, deltaY }),
  };
}

function finger(element: Element) {
  const { left, top } = element.getBoundingClientRect();
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: readonly (readonly [number, number])[]) =>
    protocol().send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ ...toPage(element, left + x, top + y), id })),
    });
}

type Listening = Parameters<EventTarget['addEventListener']>;

/** Follows which listeners a target has. */
function watchListeners() {
  const open = new Map<string, number>();
  const count = (target: EventTarget, type: string, by: number): void => {
    const where = target === window ? 'window' : target === document ? 'document' : 'element';
    const key = `${where} ${type}`;
    open.set(key, (open.get(key) ?? 0) + by);
  };
  // The test runner gives the window functions of its own, which do not go through the prototype.
  const owners = [EventTarget.prototype, window].filter((owner) => Object.hasOwn(owner, 'addEventListener'));
  for (const owner of owners) {
    for (const [name, by] of [
      ['addEventListener', 1],
      ['removeEventListener', -1],
    ] as const) {
      const original = Reflect.get(owner, name) as (this: EventTarget, ...args: Listening) => void;
      vi.spyOn(owner, name).mockImplementation(function (this: EventTarget, ...args: Listening) {
        count(this, args[0], by);
        original.apply(this, args);
      });
    }
  }
  const input = /^\w+ (pointer|mouse|touch|wheel|lostpointer|gotpointer|click|dblclick|contextmenu|focus|key|blur)/;
  return () => Object.fromEntries([...open].filter(([key, number]) => number !== 0 && input.test(key)));
}

const sequence = [
  [40, 70],
  [60, 90],
  [240, 40],
] as const;
/** What a drag of node `a` along the sequence says: 1:1 with the pointer, and what is under it. */
const dragged = ['drag a move 60,90 pane', 'drag a move 240,40 b', 'drag a end 240,40 b'];

beforeEach(() => {
  log = [];
});
afterEach(async () => {
  vi.restoreAllMocks();
  await protocol().send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 0, y: 0, button: 'left' });
});

describe('in every place', () => {
  it('drags a node, and the sample driver gives the same result', async () => {
    const { root, pipeline, state } = await show(Plain);
    await hand(root).drag(...sequence);
    expect(log).toEqual(dragged);
    log = [];
    const driver = new SampleDriver(pipeline, clock);
    const place = ([x, y]: readonly [number, number]) => ({ x, y });
    const [from, over, to] = sequence;
    driver.down(place(from), targetOf({ kind: 'node', id: 'a' }));
    driver.move(place(over), targetOf({ kind: 'pane' }));
    expect(state.dragging()).toBe(true);
    driver.move(place(to), targetOf({ kind: 'node', id: 'b' }));
    driver.up();
    expect(log).toEqual(dragged);
  });

  it('works inside shadow DOM', async () => {
    const { root, pipeline } = await show(Shadow);
    expect(root.getRootNode()).toBeInstanceOf(ShadowRoot);
    await hand(root).drag(...sequence);
    expect(log).toEqual(dragged);
    const { left, top } = root.getBoundingClientRect();
    expect(pipeline.hitTest({ x: left + 230, y: top + 30 }).nodeId).toBe('b');
    expect(pipeline.hitTest({ x: left - 5, y: top - 5 }).part.kind).toBe('root');
  });

  it('works inside an iframe', async () => {
    TestBed.configureTestingModule({ providers: providers() });
    const frame = document.createElement('iframe');
    frame.style.cssText = 'width: 500px; height: 400px; margin: 25px; border: 5px solid';
    document.body.append(frame);
    const inner = frame.contentDocument;
    if (!inner) throw new Error('The frame has no document.');
    const hostElement = inner.createElement('div');
    inner.body.append(hostElement);
    const page = createComponent(Plain, { hostElement, environmentInjector: TestBed.inject(EnvironmentInjector) });
    for (const sheet of document.querySelectorAll('style')) inner.head.append(sheet.cloneNode(true));
    const app = TestBed.inject(ApplicationRef);
    app.attachView(page.hostView);
    await app.whenStable();
    const root = find('.flow', inner);
    expect(root.ownerDocument).toBe(inner);
    await hand(root).drag(...sequence);
    expect(log).toEqual(dragged);
    page.destroy();
    frame.remove();
  });

  it('works under a scaled ancestor, in the pixels of the flow', async () => {
    const { root } = await show(Scaled);
    await hand(root).drag(...(sequence.map(([x, y]) => [x / 2, y / 2]) as [[number, number], [number, number]]));
    expect(log).toEqual(dragged);
  });

  it('gives a pointer to the innermost of two nested flows, and never to both', async () => {
    const { services } = await show(Nested);
    const [outer, inner] = services;
    if (!outer || !inner) throw new Error('One flow is missing.');
    await hand(inner.root).drag(...sequence);
    expect(log).toEqual(dragged);
    log = [];
    const mouse = hand(inner.root);
    await mouse.move(150, 200);
    await mouse.down();
    await mouse.move(160, 200);
    expect([outer.state.active(), inner.state.active()]).toEqual([[], ['pane-pan']]);
    await mouse.up();
    await mouse.wheel(100);
    expect(log).toEqual(['pan move 160,200 pane', 'pan end 160,200 pane', 'wheel']);
    // The padding of the node around the inner flow belongs to the outer one.
    log = [];
    await hand(outer.root).drag([10, 10], [20, 10]);
    expect(log).toEqual(['drag host move 20,10 host', 'drag host end 20,10 host']);
    // A drag in the outer flow does not swallow the next click in the inner one.
    log = [];
    const button = hand(find('button'));
    await button.move(5, 5);
    await button.down();
    await button.up();
    expect(log).toEqual(['button']);
  });
});

describe('a pointer', () => {
  it('stays with its gesture outside the flow, without a listener on the document or the window', async () => {
    const { root, state } = await show(Plain);
    const listeners = watchListeners();
    const mouse = hand(root);
    await mouse.move(150, 200);
    await mouse.down();
    await mouse.move(160, 200);
    await mouse.move(160, 450);
    expect(state.panning()).toBe(true);
    expect(listeners()).toEqual({});
    await mouse.up();
    expect(log.at(-1)).toBe('pan end 160,450 root');
    expect(state.pointerDown()).toBe(false);
  });

  it('is not lost when a flick leaves the flow before the threshold', async () => {
    const { root } = await show(Plain);
    await hand(root).drag([150, 299], [150, 330], [150, 340]);
    expect(log.at(-1)).toBe('pan end 150,340 root');
  });

  it('is a pen or a finger as well, and a finger is never "panning"', async () => {
    const { root, state } = await show(Plain);
    await hand(root, 'pen').drag(...sequence);
    expect(log).toEqual(dragged);
    log = [];
    const touch = finger(root);
    await touch('touchStart', [150, 200]);
    await touch('touchMove', [190, 200]);
    await touch('touchMove', [240, 40]);
    expect(state.active()).toEqual(['pane-pan']);
    expect(state.panning()).toBe(false);
    await touch('touchEnd');
    expect(log).toContain('pan move 240,40 b');
    expect(log.at(-1)).toBe('pan end 240,40 b');
    expect(state.active()).toEqual([]);
  });

  it('is given up when the browser takes it to scroll the page', async () => {
    const { root, state } = await show(Plain);
    const space = document.createElement('div');
    space.style.height = '5000px';
    document.body.append(space);
    find('.pane').style.touchAction = 'auto';
    const touch = finger(root);
    await touch('touchStart', [150, 250]);
    for (const y of [230, 200, 160, 120]) await touch('touchMove', [150, y]);
    await touch('touchEnd');
    await vi.waitFor(() => {
      expect(state.pointerDown()).toBe(false);
    });
    expect(log.at(-1)).toBe('pan cancel');
    expect(state.active()).toEqual([]);
    space.remove();
    window.scrollTo(0, 0);
  });
});

describe('a gesture that is cut short', () => {
  async function dragging() {
    const listeners = watchListeners();
    const page = await show(Plain);
    const idle = listeners();
    const mouse = hand(page.root);
    await mouse.move(230, 70);
    await mouse.down();
    await mouse.move(250, 90);
    expect(page.state.dragging()).toBe(true);
    expect(page.root.hasPointerCapture(1)).toBe(true);
    return { ...page, mouse, listeners, idle };
  }

  it('is cancelled when its node is deleted, and leaves nothing behind', async () => {
    const { fixture, nodes, state, root, listeners, idle, mouse } = await dragging();
    nodes.setNodes([testNode('a', 20, 20)]);
    (fixture.componentInstance as Plain).nodes.set(['a']);
    await fixture.whenStable();
    expect(log.at(-1)).toBe('drag b cancel');
    expect(state.active()).toEqual([]);
    expect(root.hasPointerCapture(1)).toBe(false);
    expect(listeners()).toEqual(idle);
    await mouse.move(200, 200);
    await mouse.up();
    expect(log.at(-1)).toBe('drag b cancel');
  });

  it('goes on when its node is only not rendered', async () => {
    const { fixture, mouse } = await dragging();
    (fixture.componentInstance as Plain).nodes.set(['a']);
    await fixture.whenStable();
    await mouse.up();
    expect(log.at(-1)).toBe('drag b end 250,90 pane');
  });

  it('is cancelled when the capture is lost', async () => {
    const { root, state } = await dragging();
    root.releasePointerCapture(1);
    await hand(root).move(260, 90);
    expect(log.at(-1)).toBe('drag b cancel');
    expect(state.active()).toEqual([]);
  });

  it('is followed by no click when it is taken out while the pointer is down', async () => {
    const { root, pipeline } = await show(Plain);
    pipeline.onTarget('pane', 'click', () => log.push('click'));
    const remove = pipeline.addGesture({
      name: 'tool',
      priority: gesturePriorities['pane-pan'] + 1,
      recognize: () => ({ threshold: { distance: 1 }, start: () => session('tool') }),
    });
    const mouse = hand(root);
    await mouse.move(150, 200);
    await mouse.down();
    await mouse.move(190, 220);
    // The browser captures the pointer with the event after the one that asks for it.
    await mouse.move(195, 220);
    remove();
    expect(log.at(-1)).toBe('tool cancel');
    log = [];
    await mouse.move(200, 220);
    await mouse.up();
    expect(log).toEqual([]);
    // Only the press it was cut short in.
    await mouse.down();
    await mouse.up();
    expect(log).toEqual(['click']);
  });

  it('is cancelled when the flow is destroyed, and every listener goes', async () => {
    const { fixture, state, listeners } = await dragging();
    fixture.destroy();
    expect(log.at(-1)).toBe('drag b cancel');
    expect(state.active()).toEqual([]);
    expect(listeners()).toEqual({});
  });
});

describe('a flow that ends during a gesture', () => {
  it('takes back what the gesture wrote, while the services still work', async () => {
    const { fixture, root, pipeline, nodes } = await show(Plain);
    const [flow] = fixture.debugElement.queryAll(({ nativeElement }) => nativeElement === root);
    const scope = flow?.injector.get(FlowScope);
    if (!scope) throw new Error('The flow has no scope.');
    pipeline.addGesture(runInInjectionContext(scope.injector, () => new Move()));
    const mouse = hand(root);
    await mouse.move(30, 70);
    await mouse.down();
    await mouse.move(90, 90);
    expect(nodes.node('a')?.position).not.toEqual({ x: 20, y: 20 });
    fixture.destroy();
    expect(log).toEqual(['cancelled, live: true']);
    expect(nodes.node('a')?.position).toEqual({ x: 20, y: 20 });
  });
});

describe('a click and a drag', () => {
  it('leaves the content of a node alone until it is dragged', async () => {
    const { root } = await show(Plain);
    const button = hand(find('button'));
    await button.move(5, 5);
    await button.down();
    await button.up();
    expect(log).toEqual(['button']);
    log = [];
    await button.drag([5, 5], [15, 5]);
    expect(log.filter((entry) => entry === 'button')).toEqual([]);
    expect(log.at(-1)).toMatch(/^drag a end/);
    const field = hand(find('input'));
    await field.move(5, 5);
    await field.down();
    await field.up();
    expect(root.ownerDocument.activeElement).toBe(find('input'));
    log = [];
    await field.drag([5, 5], [15, 5]);
    expect(log.at(-1)).toMatch(/^drag a end/);
    log = [];
    await hand(find('span')).drag([5, 5], [15, 5]);
    expect(log).toEqual([]);
  });

  it('is reported for the parts, with the double click and the menu', async () => {
    const { root, pipeline } = await show(Plain);
    for (const kind of ['node', 'pane'] as const)
      for (const type of ['click', 'double-click', 'context-menu', 'enter', 'leave'] as const)
        pipeline.onTarget(kind, type, ({ part }) => log.push(`${part.kind} ${type}`));
    const mouse = hand(root);
    await mouse.move(150, 200);
    await mouse.move(230, 30);
    expect(log).toEqual(['pane enter', 'pane leave', 'node enter']);
    log = [];
    await mouse.down();
    await mouse.up();
    await mouse.down('left', 2);
    await mouse.up(2);
    expect(log).toEqual(['node click', 'node click', 'node double-click']);
    log = [];
    await mouse.down('right');
    await mouse.up();
    expect(log).toEqual(['node context-menu']);
    log = [];
    await mouse.move(230, 400);
    expect(log).toEqual(['node leave']);
  });

  it('opens no menu when the right button pans', async () => {
    const { root, pipeline } = await show(Plain, provideWireloom(withDefaults({ panOnDrag: [2] })));
    const prevented: boolean[] = [];
    const listen = (event: Event): void => {
      prevented.push(event.defaultPrevented);
    };
    document.addEventListener('contextmenu', listen);
    pipeline.onTarget('pane', 'context-menu', () => log.push('menu'));
    const mouse = hand(root);
    await mouse.move(150, 200);
    await mouse.down('right');
    await mouse.up();
    expect(log).toEqual([]);
    await mouse.down('right');
    await mouse.move(170, 200);
    await mouse.up();
    expect(log.at(-1)).toBe('pan end 170,200 pane');
    expect(prevented).toEqual([true, true]);
    // With the pan key it is the left button that pans.
    log = [];
    const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32 };
    await protocol().send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...space });
    await mouse.down('right');
    await mouse.up();
    await protocol().send('Input.dispatchKeyEvent', { type: 'keyUp', ...space });
    document.removeEventListener('contextmenu', listen);
    expect(log).toEqual(['menu']);
    expect(prevented).toEqual([true, true, false]);
  });
});

describe('the listeners', () => {
  it('are as many for ten nodes as for ten thousand, and none for a pointer is outside the flow', async () => {
    const counts: Record<string, number>[] = [];
    for (const size of [10, 10_000]) {
      const listeners = watchListeners();
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: providers() });
      const fixture = TestBed.createComponent(Plain);
      // Without `a`, which has a button with a listener of the application.
      fixture.componentInstance.nodes.set(Array.from({ length: size }, (_, i) => `n${i.toString()}`));
      await fixture.whenStable();
      counts.push(listeners());
      fixture.destroy();
      expect(listeners()).toEqual({});
      vi.restoreAllMocks();
    }
    expect(counts[0]).toEqual(counts[1]);
    expect(
      Object.keys(counts[0] ?? {})
        .filter((key) => !key.startsWith('element'))
        .sort(),
    ).toEqual(['document keydown', 'document keyup', 'window blur', 'window contextmenu']);
  });
});

describe('the focus and the keys', () => {
  it('are heard for all parts with one listener', async () => {
    const { root, pipeline } = await show(Plain);
    pipeline.onFocus((event) =>
      log.push(event ? `${event.target.owner?.id ?? 'flow'} ${String(event.fromKeyboard)}` : 'gone'),
    );
    pipeline.onKey((sample) =>
      log.push(`${sample?.key ?? 'forget'} ${String(sample?.inInput)} ${String(sample?.target?.nodeId)}`),
    );
    const mouse = hand(root);
    await mouse.move(230, 30);
    await mouse.down();
    await mouse.up();
    expect(log).toEqual(['b false']);
    log = [];
    await protocol().send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'x', code: 'KeyX' });
    expect(log).toEqual(['x false b']);
    log = [];
    find('input').focus();
    await protocol().send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'y', code: 'KeyY' });
    expect(log).toEqual(['a true', 'y true a']);
    log = [];
    find('input').blur();
    expect(log).toEqual(['gone']);
  });
});
