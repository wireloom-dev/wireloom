// The part of the pipeline that a DOM without layout can show: the directives, the server and the
// events a browser sends only in special cases. The rest is in default-input-pipeline.browser.spec.ts.
import { Component, PLATFORM_ID, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom, withClock, withDefaults, withGestures } from '../config';
import { EdgesState, ElementRegistry, FlowClock, InputPipeline, InteractionState, NodesState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNode } from '../node';
import {
  FakeClock,
  FakeEdgesState,
  FakeNodesState,
  createFlowInjector,
  fake,
  render,
  renderOnServer,
  testNode,
} from '../testing-internal';
import { FLOW_GESTURES, FLOW_OVERRIDES } from '../tokens';
import {
  gesturePriorities,
  type FlowGesture,
  type GestureClaim,
  type InteractionBoundary,
  type KeySample,
  type PointerSample,
  type WheelSample,
} from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { noop } from '../utils/noop';
import { WlNoDrag, WlNoKey, WlNoPan, WlNoWheel, injectInteraction } from './index';

@Component({
  selector: 'app-boundaries',
  imports: [WlFlow, WlNoDrag, WlNoKey, WlNoPan, WlNoWheel],
  template: `
    <p wlNoDrag>outside a flow</p>
    <div wlFlow>
      <p wlNoDrag wlNoPan></p>
      <p wlNoWheel [wlNoKey]="false"></p>
    </div>
  `,
})
class Boundaries {}

let log: string[] = [];
beforeEach(() => {
  log = [];
});

/** Claims everything beyond a pixel, or a click. */
class Any implements FlowGesture {
  readonly name: string = 'any';
  readonly priority = 1;
  recognize(sample: PointerSample): GestureClaim {
    return {
      threshold: { distance: 1 },
      start: () => ({
        move: ({ container, flow, time }) => {
          log.push(`move ${JSON.stringify([container, flow, time, sample.pointerType, sample.modifiers.shift])}`);
        },
        end: () => log.push('end'),
        cancel: () => log.push('cancel'),
      }),
      click: () => log.push('press'),
    };
  }
}

function setup(gesture = Any) {
  TestBed.configureTestingModule({ providers: provideWireloom(withGestures(gesture)) });
  const clock = new FakeClock();
  const injector = createFlowInjector(
    // The gestures of the library go, so that the one of a test is alone.
    ...Object.keys(gesturePriorities).map((name) => provideBuiltIn(FLOW_GESTURES, () => ({ remove: name }))),
    { provide: FlowClock, useValue: clock },
    { provide: NodesState, useClass: FakeNodesState },
    { provide: EdgesState, useClass: FakeEdgesState },
  );
  const root = document.createElement('div');
  root.innerHTML = '<p><b></b></p>';
  document.body.append(root);
  const part = root.firstElementChild as HTMLElement;
  const inner = part.firstElementChild as HTMLElement;
  const pipeline = injector.get(InputPipeline);
  const detach = pipeline.attach(root);
  const pointer = (type: string, clientX: number, init: PointerEventInit = {}, on: Element = inner): PointerEvent => {
    const event = new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: 1,
      isPrimary: true,
      clientX,
      buttons: type === 'pointerup' ? 0 : 1,
      ...init,
    });
    on.dispatchEvent(event);
    return event;
  };
  return {
    clock,
    root,
    part,
    inner,
    pipeline,
    detach,
    pointer,
    registry: injector.get(ElementRegistry),
    nodes: injector.get(NodesState),
    state: injector.get(InteractionState),
  };
}

describe('the boundary directives', () => {
  it('register inside a flow and end with their element', async () => {
    const known = new Map<string, () => boolean>();
    const registry = fake(ElementRegistry, {
      registerBoundary: (_element: Element, boundary: InteractionBoundary, enabled: () => boolean) => {
        known.set(boundary, enabled);
        return () => known.delete(boundary);
      },
    });
    const { fixture } = await render(Boundaries, [
      { provide: FLOW_OVERRIDES, useValue: [{ provide: ElementRegistry, useValue: registry }] },
    ]);
    expect([...known].map(([boundary, enabled]) => [boundary, enabled()])).toEqual([
      ['nodrag', true],
      ['nopan', true],
      ['nokey', false],
      ['nowheel', true],
    ]);
    fixture.destroy();
    expect(known.size).toBe(0);
  });
});

describe('on the server', () => {
  it('renders and touches nothing of a browser', async () => {
    expect(await renderOnServer(Boundaries)).toContain('outside a flow');
  });

  it('takes registrations and keeps, attaches and schedules nothing', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const listen = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const clock = new FakeClock();
    let made = 0;
    class Counted extends Any {
      constructor() {
        super();
        made++;
      }
    }
    const injector = createFlowInjector({ provide: FlowClock, useValue: clock }, withGestures(Counted).providers);
    const pipeline = injector.get(InputPipeline);
    const registry = injector.get(ElementRegistry);
    const element = document.createElement('div');
    const stops = [
      pipeline.attach(element),
      pipeline.addGesture(new Any()),
      pipeline.onTarget('node', 'click', () => undefined),
      pipeline.onKey(() => undefined),
      pipeline.onFocus(() => undefined),
      registry.register(element, { kind: 'node', id: 'a' }),
      registry.registerBoundary(element, 'nodrag'),
    ];
    expect(registry.elementOf('node', 'a')).toBeNull();
    expect(registry.resolve([element], document.body).boundaries.size).toBe(0);
    const { active, pointerDown } = runInInjectionContext(injector, injectInteraction);
    expect([active(), pointerDown()]).toEqual([[], false]);
    for (const stop of stops) stop();
    expect(listen).not.toHaveBeenCalled();
    expect(clock.waiting).toBe(0);
    expect(made).toBe(0);
    listen.mockRestore();
  });
});

describe('the native events', () => {
  it('become samples with the time of the clock and three positions', () => {
    const { pointer, root, clock } = setup();
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 200, 100));
    vi.spyOn(root, 'offsetWidth', 'get').mockReturnValue(400);
    vi.spyOn(root, 'offsetHeight', 'get').mockReturnValue(200);
    clock.advance(7);
    pointer('pointerdown', 110, { clientY: 60, shiftKey: true, pointerType: 'pen' });
    pointer('pointermove', 120, { clientY: 60, pointerType: 'pen' });
    expect(log).toEqual([`move ${JSON.stringify([{ x: 40, y: 20 }, { x: 40, y: 20 }, 7, 'pen', true])}`]);
  });

  it('prevent the default of a pressed middle button only', () => {
    const { pointer } = setup();
    expect(pointer('pointerdown', 0).defaultPrevented).toBe(false);
    pointer('pointerup', 0);
    expect(pointer('pointerdown', 0, { button: 1 }).defaultPrevented).toBe(true);
    expect(log).toEqual(['press']);
  });

  it('let a gesture prevent the default of a press, a turn of the wheel and a key', () => {
    const { pointer, pipeline, inner } = setup();
    const seen: (PointerSample | WheelSample | KeySample | null)[] = [];
    pipeline.addGesture({
      name: 'stop',
      priority: 9,
      recognize: (sample) => {
        seen.push(sample);
        sample.preventDefault();
        return null;
      },
      wheel: (sample) => {
        seen.push(sample);
        sample.preventDefault();
        return true;
      },
    });
    pipeline.onKey((sample) => {
      seen.push(sample);
      sample?.preventDefault();
    });
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 1, deltaY: 2, deltaMode: 1 });
    inner.dispatchEvent(wheel);
    const key = new KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: 'a', code: 'KeyA', repeat: true });
    inner.dispatchEvent(key);
    window.dispatchEvent(new Event('blur'));
    expect([pointer('pointerdown', 0), wheel, key].map((event) => event.defaultPrevented)).toEqual([true, true, true]);
    expect(seen).toMatchObject([
      { kind: 'wheel', deltaX: 1, deltaY: 2, deltaMode: 1 },
      { kind: 'key', key: 'a', code: 'KeyA', down: false, repeat: true, inInput: false },
      null,
      { kind: 'pointer', type: 'down' },
    ]);
  });

  it('end a press whose release was not heard', () => {
    const { pointer, state } = setup();
    pointer('pointerdown', 0);
    pointer('pointermove', 10);
    expect(state.active()).toEqual(['any']);
    pointer('pointermove', 20, { buttons: 0 });
    expect(log.at(-1)).toBe('cancel');
    expect(state.pointerDown()).toBe(false);
  });

  it('end a press no gesture waits for when the pointer leaves the flow', () => {
    class None extends Any {
      override recognize = (): never => null as never;
    }
    const { pointer, state, root } = setup(None);
    pointer('pointerdown', 0);
    expect(state.pointerDown()).toBe(true);
    pointer('pointerleave', 0, {}, root);
    expect(state.pointerDown()).toBe(false);
  });

  it('swallow the click after a drag, but not one from the keyboard or of a press the flow did not see', () => {
    const { pointer, inner, part } = setup();
    const clicks: number[] = [];
    inner.addEventListener('click', ({ detail }) => clicks.push(detail));
    const click = (detail: number): boolean =>
      inner.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    pointer('pointerdown', 0);
    pointer('pointermove', 10);
    pointer('pointerup', 10);
    expect(click(1)).toBe(false);
    expect(click(0)).toBe(true);
    expect(clicks).toEqual([0]);
    // Something in the node keeps the press for itself.
    part.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    pointer('pointerdown', 0);
    expect(click(1)).toBe(true);
    expect(clicks).toEqual([0, 1]);
  });

  it('look for nothing on the screen after a drag, and leave a click of the keyboard where it is', () => {
    class Still extends Any {
      override recognize(): GestureClaim {
        const session = { move: noop, end: noop, cancel: noop, isClick: () => still };
        return { threshold: { distance: 1 }, start: () => session };
      }
    }
    let still = false;
    const { pointer, inner, part, pipeline, registry } = setup(Still);
    registry.register(part, { kind: 'node', id: 'a' });
    pipeline.onTarget('node', 'click', ({ part }) => log.push(part.kind));
    const hit = vi.spyOn(pipeline, 'hitTest');
    const drag = (): void => {
      pointer('pointerdown', 0);
      pointer('pointermove', 10);
      pointer('pointerup', 10);
      log = [];
    };
    drag();
    inner.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    still = true;
    drag();
    inner.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect([log, hit.mock.calls]).toEqual([['node'], []]);
  });

  it('tell what was clicked twice and where a menu was asked for, except while a gesture runs', () => {
    const { pointer, inner, part, pipeline, registry } = setup();
    registry.register(part, { kind: 'node', id: 'a' });
    pipeline.onTarget('node', 'context-menu', () => log.push('menu'));
    pipeline.onTarget('node', 'double-click', () => log.push('twice'));
    const menu = (): boolean =>
      inner.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 0 }));
    expect(menu()).toBe(true);
    inner.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(log).toEqual(['menu', 'twice']);
    pointer('pointerdown', 0);
    pointer('pointermove', 10);
    expect(menu()).toBe(false);
    expect(log.filter((entry) => entry === 'menu')).toHaveLength(1);
  });

  it('mean nothing on an element whose part goes while it is not pressed', () => {
    const { pointer, part, registry, state, nodes } = setup();
    const remove = registry.register(part, { kind: 'custom', name: 'note' });
    registry.register(document.createElement('p'), { kind: 'node', id: 'other' })();
    pointer('pointerdown', 0);
    pointer('pointermove', 10);
    nodes.setNodes([testNode('a', 0, 0)]);
    remove();
    expect(log.at(-1)).toBe('cancel');
    expect(state.active()).toEqual([]);
  });

  it('do not end the gesture of an edge that is only not rendered, nor one of the canvas', () => {
    class Pan extends Any {
      override readonly name = 'pane-pan';
    }
    const { pointer, part, registry, state } = setup(Pan);
    const remove = registry.register(part, { kind: 'edge', id: 'e' });
    pointer('pointerdown', 0, { button: 1 });
    pointer('pointermove', 10, { buttons: 4 });
    expect(state.active()).toEqual(['pane-pan']);
    remove();
    expect(state.active()).toEqual(['pane-pan']);
  });

  it('are not heard any more after the flow is detached, also when another element took over', () => {
    const { pointer, detach, pipeline, state, root } = setup();
    pointer('pointerdown', 0);
    pointer('pointermove', 10);
    const second = pipeline.attach(document.createElement('div'));
    expect(log.at(-1)).toBe('cancel');
    detach();
    log = [];
    pointer('pointerdown', 0);
    expect(state.pointerDown()).toBe(false);
    second();
    second();
    pipeline.attach(root);
    pointer('pointerdown', 0);
    pointer('pointerup', 0);
    expect(log).toEqual(['press']);
  });
});

describe('a click', () => {
  /** What Angular makes of an event from before the hydration: it is not dispatched any more, so it has no path. */
  const repeated = (target: Element, eventPhase = 101) =>
    Object.defineProperties(new MouseEvent('click'), { target: { value: target }, eventPhase: { value: eventPhase } });

  it('from before the hydration is reported once, for the part it was on', () => {
    const { pipeline, registry, inner, part, root } = setup();
    registry.register(part, { kind: 'node', id: 'a' });
    const heard: string[] = [];
    pipeline.onTarget('node', 'click', ({ part: { kind } }) => heard.push(kind));
    const event = repeated(inner);
    pipeline.replay(event);
    pipeline.replay(event);
    expect(heard).toEqual(['node']);
    // Any other one was heard by the listeners of the pipeline already.
    pipeline.replay(repeated(inner, 3));
    expect(heard).toEqual(['node']);
    pipeline.replay(repeated(root));
    expect(heard).toEqual(['node']);
  });

  it('that has hydrated a flow in a deferred block is reported too: it is over by then', () => {
    const { pipeline, registry, inner, part } = setup();
    registry.register(part, { kind: 'node', id: 'a' });
    const click = vi.fn();
    pipeline.onTarget('node', 'click', click);
    pipeline.replay(repeated(inner, 0));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('from before the hydration means nothing to a flow that is gone', () => {
    const { pipeline, registry, inner, part, detach } = setup();
    registry.register(part, { kind: 'node', id: 'a' });
    const click = vi.fn();
    pipeline.onTarget('node', 'click', click);
    detach();
    pipeline.replay(repeated(inner));
    expect(click).not.toHaveBeenCalled();
  });

  it('is handled exactly once by a flow, which has a listener of Angular as well', async () => {
    const clicks = vi.fn();
    @Component({
      imports: [WlFlow, WlNode],
      template: `<div wlFlow (nodeClick)="clicks($event)">
        <div wlNode id="a" [position]="{ x: 0, y: 0 }"><b>a</b></div>
      </div>`,
    })
    class Page {
      protected readonly clicks = clicks;
    }
    const { element } = await render(Page);
    element('b').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    expect(clicks).toHaveBeenCalledTimes(1);
  });
});

describe('the keys', () => {
  it('are typing in a field and behind a boundary, by class or by directive', () => {
    const { pipeline, inner, part, registry } = setup();
    pipeline.onKey((sample) => log.push(String(sample?.inInput)));
    const press = (element: Element = inner): boolean =>
      element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
    press();
    const remove = registry.registerBoundary(part, 'nokey');
    press();
    remove();
    part.className = 'nokey';
    press();
    // Outside the flow a field takes its keys too.
    press(document.body.appendChild(document.createElement('input')));
    expect(log).toEqual(['false', 'true', 'true', 'true']);
  });
});

describe('the scope of the keys', () => {
  const flow = () => {
    const injector = createFlowInjector({ provide: FlowClock, useValue: new FakeClock() });
    const pipeline = injector.get(InputPipeline);
    return { root: document.createElement('div'), pipeline };
  };
  const press = (element: Element): void => {
    element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
  };

  it.each([
    ['document', ['outer', 'inner', 'outer', 'inner', 'outer', 'inner']],
    ['element', ['outer', 'inner']],
  ] as const)('is the %s: every flow hears the page, or the innermost one what is in it', (keyScope, expected) => {
    TestBed.configureTestingModule({
      providers: provideWireloom(withClock(new FakeClock()), withDefaults({ keyScope })),
    });
    const outer = flow();
    const inner = flow();
    outer.root.append(inner.root);
    document.body.append(outer.root);
    outer.pipeline.onKey(() => log.push('outer'));
    inner.pipeline.onKey(() => log.push('inner'));
    outer.pipeline.attach(outer.root);
    inner.pipeline.attach(inner.root);
    for (const element of [document.body, outer.root, inner.root]) press(element);
    expect(log).toEqual(expected);
  });

  const pressWith = (pointerType: string) => new PointerEvent('pointerdown', { bubbles: true, pointerType });
  // The flags of a finger cannot be relied on.
  it.each<[string, () => Event, string[]]>([
    ['a press of the mouse', () => pressWith('mouse'), ['Shift down', 'Shift up', 'press']],
    ['a turn of the wheel', () => new WheelEvent('wheel', { bubbles: true }), ['Shift down', 'Shift up', 'wheel']],
    ['a press of a finger', () => pressWith('touch'), ['Shift down', 'press']],
  ])('compares the modifiers with the ones that are down, before a gesture sees %s', (_, make, expected) => {
    TestBed.configureTestingModule({ providers: provideWireloom(withClock(new FakeClock())) });
    const { root, pipeline } = flow();
    document.body.append(root);
    pipeline.onKey((sample) => log.push(`${sample?.key ?? ''} ${sample?.down ? 'down' : 'up'}`));
    pipeline.addGesture({
      name: 'probe',
      priority: 1000,
      alongside: [],
      recognize: () => {
        log.push('press');
        return null;
      },
      wheel: () => {
        log.push('wheel');
        return false;
      },
    });
    pipeline.attach(root);
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Shift', code: 'ShiftLeft', shiftKey: true }),
    );
    root.dispatchEvent(make());
    expect(log).toEqual(expected);
  });

  it('hears a release outside of the element too, or the key would stay down', () => {
    TestBed.configureTestingModule({
      providers: provideWireloom(withClock(new FakeClock()), withDefaults({ keyScope: 'element' })),
    });
    const { root, pipeline } = flow();
    document.body.append(root);
    pipeline.onKey((sample) => log.push(`${sample?.key ?? ''} ${sample?.down ? 'down' : 'up'}`));
    pipeline.attach(root);
    press(root);
    press(document.body);
    document.body.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
    expect(log).toEqual(['a down', 'a up']);
  });
});
