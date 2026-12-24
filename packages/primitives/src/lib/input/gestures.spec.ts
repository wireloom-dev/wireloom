// The gestures of a flow without a browser: the sample driver, the fake clock and gestures written
// with the public API only.
import { Injector, inject, runInInjectionContext, signal, type Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideFlowGesture, provideWireloom, withGestures } from '../config';
import {
  EdgesState,
  FlowClock,
  FlowOptions,
  FlowTransactions,
  InputPipeline,
  InteractionState,
  Keymap,
  NodesState,
} from '../contracts';
import {
  FakeClock,
  FakeEdgesState,
  FakeNodesState,
  FakeTransactions,
  SampleDriver,
  createFlowInjector,
  fake,
  targetOf,
  testNode,
} from '../testing-internal';
import {
  gesturePriorities,
  type ActivationKey,
  type FlowGesture,
  type FlowGestureClass,
  type GestureClaim,
  type GestureContext,
  type PointerSample,
  type TargetEvent,
} from '../types';
import { provideBuiltIn } from '../utils/extensions';
import { FLOW_GESTURES } from '../tokens';
import { GestureList } from './gesture-list';
import { injectInteraction } from './index';

let log: string[] = [];

/** A gesture that writes down what happens to it. */
function gesture(
  name: string,
  settings: {
    readonly priority?: number;
    readonly alongside?: readonly string[] | '*';
    readonly yieldsTo?: readonly string[];
    readonly claim?: (sample: PointerSample, context: GestureContext) => Partial<GestureClaim> | null;
    readonly yields?: boolean;
    readonly consumes?: boolean;
  } = {},
): FlowGestureClass {
  const write = (what: string): void => {
    log.push(`${name} ${what}`);
  };
  return class implements FlowGesture {
    readonly name = name;
    readonly priority = settings.priority ?? (gesturePriorities as Record<string, number>)[name] ?? 0;
    readonly alongside = settings.alongside ?? [];
    readonly yieldsTo = settings.yieldsTo ?? [];

    recognize(sample: PointerSample, context: GestureContext): GestureClaim | null {
      write('asked');
      const claim = settings.claim ? settings.claim(sample, context) : { threshold: { distance: 1 } };
      return (
        claim && {
          start: () => {
            write('start');
            return {
              move: ({ client, type }) => {
                write(type === 'move' ? `move ${client.x.toString()}` : type);
              },
              end: () => {
                write('end');
              },
              cancel: () => {
                write('cancel');
              },
              ...(settings.yields !== false && {
                yield: () => {
                  write('yield');
                },
              }),
            };
          },
          ...claim,
        }
      );
    }
    wheel(): boolean {
      write('wheel');
      return settings.consumes ?? false;
    }
    doubleClick(): boolean {
      write('double-click');
      return settings.consumes ?? false;
    }
  };
}

const builtIn = (...classes: readonly FlowGestureClass[]): Provider[] =>
  classes.map((type) => provideBuiltIn(FLOW_GESTURES, () => type));

/** The gestures of the library go, so that the ones of a test are alone. */
const alone: Provider[] = Object.keys(gesturePriorities).map((name) =>
  provideBuiltIn(FLOW_GESTURES, () => ({ remove: name })),
);

interface Setup {
  readonly options?: Partial<Record<string, unknown>>;
  readonly keys?: readonly ActivationKey[];
  readonly overrides?: readonly Provider[];
}

function setup(gestures: readonly FlowGestureClass[], { options = {}, keys = [], overrides = [] }: Setup = {}) {
  const clock = new FakeClock();
  const injector = createFlowInjector(
    ...alone,
    ...builtIn(...gestures),
    { provide: FlowClock, useValue: clock },
    { provide: Keymap, useValue: fake(Keymap, { isActive: (key) => signal(keys.includes(key)) }) },
    ...overrides,
  );
  injector
    .get(FlowOptions)
    .connect(Object.fromEntries(Object.entries(options).map(([name, value]) => [name, signal(value)])));
  const pipeline = injector.get(InputPipeline);
  const state = runInInjectionContext(injector, injectInteraction);
  return { injector, clock, pipeline, state, driver: new SampleDriver(pipeline, clock) };
}

/** What happened, without the questions. */
const outcome = (): string[] => log.filter((entry) => !entry.endsWith('asked'));

const nodeA = targetOf({ kind: 'node', id: 'a' });
const edgeE = targetOf({ kind: 'edge', id: 'e' });
const handleA = targetOf(
  { kind: 'handle', nodeId: 'a', handleId: null, type: 'source' },
  { boundaries: ['nodrag', 'nopan'] },
);
const touch = (pointerId = 1): Partial<PointerSample> => ({
  pointerType: 'touch',
  pointerId,
  isPrimary: pointerId === 1,
});
const at = (x: number, y = 0) => ({ x, y });

const pan = gesture('pane-pan', { yieldsTo: ['pinch'], alongside: ['wheel-zoom'] });
const drag = gesture('node-drag', {
  yieldsTo: ['pinch'],
  alongside: ['wheel-zoom'],
  claim: ({ target }) => (target.owner?.kind === 'node' ? { threshold: { distance: 1 } } : null),
});
const connect = gesture('connect', {
  alongside: ['wheel-zoom'],
  claim: ({ target }) => (target.handle ? { threshold: { distance: 1 } } : null),
});
const marquee = gesture('marquee');
const pinch = gesture('pinch', {
  claim: (sample, { pointers }) =>
    sample.pointerType === 'touch' && pointers.length === 2 ? { adopt: pointers.map((p) => p.pointerId) } : null,
});
const wheelZoom = gesture('wheel-zoom', { alongside: '*', consumes: true, claim: () => null });
const all = [pan, drag, connect, marquee, pinch, wheelZoom];

beforeEach(() => {
  log = [];
});

describe('one gesture per pointer', () => {
  it('gives the pointer to the claim with the highest priority that crosses its threshold', () => {
    const { driver, state } = setup([
      gesture('far', { priority: 9, claim: () => ({ threshold: { distance: 10 } }) }),
      gesture('near', { priority: 5, claim: () => ({ threshold: { distance: 4 } }) }),
      gesture('nearest', { priority: 1, claim: () => ({ threshold: { distance: 4 } }) }),
    ]);
    driver.down(at(0));
    expect(state.active()).toEqual([]);
    expect(state.pointerDown()).toBe(true);
    // Exactly at the threshold is not beyond it.
    driver.move(at(4));
    expect(outcome()).toEqual([]);
    driver.move(at(5));
    expect(state.active()).toEqual(['near']);
    driver.move(at(50));
    driver.up();
    expect(outcome()).toEqual(['near start', 'near move 5', 'near move 50', 'near end']);
    expect(state.active()).toEqual([]);
    expect(state.pointerDown()).toBe(false);
  });

  it('starts a claim without a threshold at once and asks nobody else', () => {
    const { driver, state } = setup([
      gesture('now', { priority: 5, claim: () => ({}) }),
      gesture('later', { priority: 1 }),
    ]);
    driver.down(at(0));
    expect(state.active()).toEqual(['now']);
    driver.up();
    expect(log).toEqual(['now asked', 'now start', 'now end']);
  });

  it('starts a long press after its time, on the clock of the flow', () => {
    const press = gesture('press', { priority: 20, claim: () => ({ threshold: { duration: 300 } }) });
    const held = setup([press, pan]);
    held.driver.down(at(0), undefined, touch());
    held.clock.advance(299);
    expect(outcome()).toEqual([]);
    held.clock.advance(1);
    expect(held.state.active()).toEqual(['press']);

    log = [];
    const moved = setup([press, pan]);
    moved.driver.down(at(0), undefined, touch());
    moved.driver.move(at(20), undefined, touch());
    expect(moved.clock.waiting).toBe(0);
    moved.clock.advance(500);
    expect(moved.state.active()).toEqual(['pane-pan']);
  });

  it('calls the click of the claim with the highest priority when no threshold was crossed', () => {
    const clicked = (name: string, priority: number, distance: number) =>
      gesture(name, { priority, claim: () => ({ threshold: { distance }, click: () => log.push(`${name} click`) }) });
    const { driver } = setup([clicked('low', 1, 10), clicked('high', 2, 3), gesture('none', { priority: 3 })]);
    driver.down(at(0));
    driver.up();
    expect(outcome()).toEqual(['high click']);
    // The pointer has left the tolerance of the first and not the one of the second.
    log = [];
    const second = setup([
      clicked('low', 1, 10),
      gesture('high', {
        priority: 2,
        claim: () => ({ threshold: { distance: 3 }, start: undefined as never, click: () => log.push('high click') }),
      }),
    ]);
    second.driver.down(at(0));
    second.driver.move(at(5));
    second.driver.up();
    expect(outcome()).toEqual(['low click']);
  });

  it('measures the threshold in screen pixels, whatever the zoom is', () => {
    const { driver, state } = setup([gesture('any', { claim: () => ({ threshold: { distance: 5 } }) })]);
    driver.down(at(0));
    driver.move(at(4), undefined, { flow: at(400), container: at(200) });
    expect(state.active()).toEqual([]);
  });

  it('ends a missed press when the same pointer goes down again, and ignores strangers', () => {
    const { driver, state } = setup([pan]);
    driver.move(at(5));
    driver.up();
    driver.cancel();
    expect(log).toEqual([]);
    driver.down(at(0));
    driver.move(at(5));
    driver.down(at(9));
    expect(outcome()).toEqual(['pane-pan start', 'pane-pan move 5', 'pane-pan cancel']);
    expect(state.active()).toEqual([]);
    expect(state.pointerDown()).toBe(true);
  });

  it('is asked about a press, with every pointer that is down and every gesture that runs', () => {
    const seen: GestureContext[] = [];
    const { driver } = setup([
      gesture('watcher', {
        priority: 99,
        claim: (_sample, context) => {
          seen.push(context);
          return null;
        },
      }),
      pan,
    ]);
    driver.down(at(0), undefined, touch(1));
    driver.move(at(30), undefined, touch(1));
    driver.down(at(90), undefined, touch(2));
    expect(seen.map(({ pointers }) => pointers.map(({ client }) => client.x))).toEqual([[0], [30, 90]]);
    expect(seen.map(({ running }) => running)).toEqual([[], [{ name: 'pane-pan', pointers: [1] }]]);
  });
});

describe('the rules between gestures', () => {
  it('a pan and a node drag keep what they did and become a pinch when a second finger lands', () => {
    for (const [target, name] of [
      [undefined, 'pane-pan'],
      [nodeA, 'node-drag'],
    ] as const) {
      log = [];
      const { driver, state } = setup(all);
      driver.down(at(0), target, touch(1));
      driver.move(at(10), target, touch(1));
      expect(state.active()).toEqual([name]);
      driver.down(at(90), undefined, touch(2));
      expect(state.active()).toEqual(['pinch']);
      driver.up(undefined, touch(2));
      expect(state.active()).toEqual(['pinch']);
      driver.up(undefined, touch(1));
      expect(state.active()).toEqual([]);
      expect(outcome().slice(-4)).toEqual([`${name} yield`, 'pinch start', 'pinch up', 'pinch end']);
    }
  });

  it('a pinch does not abort a connection', () => {
    const { driver, state } = setup(all);
    driver.down(at(0), handleA, touch(1));
    driver.move(at(10), handleA, touch(1));
    driver.down(at(90), undefined, touch(2));
    driver.move(at(120), undefined, touch(2));
    expect(state.active()).toEqual(['connect']);
    driver.up(undefined, touch(2));
    driver.up(undefined, touch(1));
    expect(outcome().at(-1)).toBe('connect end');
  });

  it('cancels a gesture that yields the pointer and cannot keep its work', () => {
    const { driver } = setup([gesture('pane-pan', { yieldsTo: ['pinch'], yields: false }), pinch]);
    driver.down(at(0), undefined, touch(1));
    driver.move(at(10), undefined, touch(1));
    driver.down(at(90), undefined, touch(2));
    expect(outcome()).toContain('pane-pan cancel');
  });

  it('runs two gestures at once only when each names the other', () => {
    const left = (alongside: readonly string[]) =>
      gesture('left', { alongside, claim: ({ pointerId }) => (pointerId === 1 ? {} : null) });
    const right = (alongside: readonly string[] | '*') =>
      gesture('right', { alongside, claim: ({ pointerId }) => (pointerId === 2 ? {} : null) });
    const both = setup([left(['right']), right('*')]);
    both.driver.down(at(0), undefined, touch(1));
    both.driver.down(at(0), undefined, touch(2));
    expect(both.state.active()).toEqual(['left', 'right']);
    const one = setup([left(['right']), right([])]);
    one.driver.down(at(0), undefined, touch(1));
    one.driver.down(at(0), undefined, touch(2));
    expect(one.state.active()).toEqual(['left']);
  });

  it('a wheel turns beside a node drag and not beside a marquee', () => {
    const { driver } = setup(all);
    driver.down(at(0), nodeA);
    driver.move(at(10), nodeA);
    log = [];
    driver.wheel({ y: 100 });
    expect(log).toEqual(['wheel-zoom wheel']);

    const selecting = setup(all, { keys: ['selection'] });
    selecting.driver.down(at(0));
    selecting.driver.move(at(10));
    expect(selecting.state.selecting()).toBe(true);
    log = [];
    selecting.driver.wheel({ y: 100 });
    expect(log).toEqual([]);
  });

  it('the wheel goes to the highest priority first, until one consumes it', () => {
    const { driver } = setup([
      gesture('c', { priority: 1, consumes: true }),
      gesture('b', { priority: 2, consumes: true }),
      gesture('a', { priority: 3 }),
    ]);
    driver.wheel({ y: 1 });
    expect(log).toEqual(['a wheel', 'b wheel']);
  });

  it('the canvas does not move under a panel or the minimap', () => {
    const { driver, state } = setup(all);
    for (const kind of ['panel', 'minimap'] as const) {
      driver.down(at(0), targetOf({ kind }));
      driver.move(at(10));
      driver.up();
      driver.wheel({ y: 1 }, at(0), targetOf({ kind }));
    }
    expect(log.filter((entry) => !entry.startsWith('node-drag') && !entry.startsWith('connect'))).toEqual([]);
    expect(state.active()).toEqual([]);
  });

  it('a middle button pans over a node and never drags it', () => {
    const { driver, state } = setup(all);
    driver.down(at(0), nodeA, { button: 1 });
    driver.move(at(10));
    expect(state.active()).toEqual(['pane-pan']);
  });

  it('a finger pans while the primary button is reserved for the marquee', () => {
    const { driver, state } = setup(all, { options: { panOnDrag: [1, 2], selectionOnDrag: true } });
    driver.down(at(0), undefined, touch());
    driver.move(at(10), undefined, touch());
    expect(state.active()).toEqual(['pane-pan']);
    driver.up(undefined, touch());
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual(['marquee']);
  });

  it('a drag that starts on an input moves the node, unless the input is marked', () => {
    const { driver, state } = setup(all);
    driver.down(at(0), targetOf({ kind: 'node', id: 'a' }, { editable: true }));
    driver.move(at(10));
    expect(state.active()).toEqual(['node-drag']);
    driver.up();
    driver.down(at(0), targetOf({ kind: 'node', id: 'a' }, { editable: true, boundaries: ['nodrag', 'nopan'] }));
    driver.move(at(10));
    expect(state.active()).toEqual([]);
  });
});

describe('what the user is doing', () => {
  it('follows from the gesture that runs, in the handler of the sample', () => {
    const { driver, state } = setup(all);
    const flags = () => (['dragging', 'connecting', 'selecting', 'panning'] as const).filter((name) => state[name]());
    for (const [target, flag] of [
      [nodeA, 'dragging'],
      [handleA, 'connecting'],
      [undefined, 'panning'],
    ] as const) {
      driver.down(at(0), target);
      expect(flags()).toEqual([]);
      driver.move(at(10), target);
      expect(flags()).toEqual([flag]);
      driver.up();
      expect(flags()).toEqual([]);
    }
  });

  it('is not "panning" for a finger, as upstream', () => {
    const { driver, state } = setup(all);
    driver.down(at(0), undefined, touch());
    driver.move(at(10), undefined, touch());
    expect(state.active()).toEqual(['pane-pan']);
    expect(state.panning()).toBe(false);
  });

  it('knows a gesture already when its session starts', () => {
    let during: readonly string[] = [];
    class Early implements FlowGesture {
      readonly name = 'early';
      readonly priority = 1;
      private readonly state = inject(InteractionState);
      recognize(): GestureClaim {
        return {
          start: () => {
            during = this.state.active();
            return { move: () => undefined, end: () => undefined, cancel: () => undefined };
          },
        };
      }
    }
    setup([Early]).driver.down(at(0));
    expect(during).toEqual(['early']);
  });

  it('forgets a gesture that fails to start', () => {
    const { driver, state } = setup([
      gesture('broken', {
        claim: () => ({
          start: () => {
            throw new Error('no');
          },
        }),
      }),
    ]);
    expect(() => {
      driver.down(at(0));
    }).toThrow('no');
    expect(state.active()).toEqual([]);
  });
});

describe('gestures of an application', () => {
  const lasso = gesture('lasso', { priority: gesturePriorities.marquee + 5 });

  it.each([
    ['the application', (feature: Provider[]) => ({ root: feature, flow: [] })],
    ['the flow', (feature: Provider[]) => ({ root: [], flow: feature })],
  ])('takes part when %s provides it', (_where, place) => {
    const { root, flow } = place(provideFlowGesture(lasso));
    TestBed.configureTestingModule({ providers: root });
    const { driver, state } = setup(all, { overrides: flow });
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual(['lasso']);
  });

  it('takes part when a route or a component between them provides it', () => {
    const parent = Injector.create({ providers: provideFlowGesture(lasso), parent: TestBed.inject(Injector) });
    const list = Injector.create({ providers: builtIn(...all), parent });
    const names = runInInjectionContext(list, () => new GestureList().all().map(({ name }) => name));
    expect(names).toEqual(['pinch', 'connect', 'lasso', 'marquee', 'node-drag', 'pane-pan', 'wheel-zoom']);
  });

  it('is replaced by a gesture with its name, which gets the same presses', () => {
    const own = gesture('pane-pan', { claim: () => ({ threshold: { distance: 1 }, click: () => log.push('own') }) });
    TestBed.configureTestingModule({ providers: provideWireloom(withGestures(own)) });
    const { driver } = setup(all);
    driver.down(at(0), handleA);
    driver.up();
    expect(log).not.toContain('own');
    driver.down(at(0));
    driver.up();
    expect(log).toContain('own');
  });

  it('is never asked when it is removed, and a lasso gets the presses of the marquee', () => {
    TestBed.configureTestingModule({
      providers: provideWireloom(withGestures({ remove: 'marquee' }, lasso)),
    });
    const { driver, state } = setup(all, { keys: ['selection'] });
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual(['lasso']);
    driver.up();
    driver.wheel({ y: 1 });
    expect(log.filter((entry) => entry.startsWith('marquee'))).toEqual([]);
  });

  it('comes and goes while the flow runs, and the application has the last word', () => {
    TestBed.configureTestingModule({ providers: provideWireloom(withGestures({ remove: 'minimap-pan' })) });
    const { driver, pipeline, state } = setup([pan]);
    const add = (type: FlowGestureClass) => pipeline.addGesture(new type());
    add(gesture('minimap-pan', { priority: 99 }));
    const remove = add(gesture('pane-pan', { claim: () => ({ threshold: { distance: 50 } }) }));
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual([]);
    driver.move(at(60));
    expect(state.active()).toEqual(['pane-pan']);
    remove();
    expect(outcome().at(-1)).toBe('pane-pan cancel');
    expect(state.active()).toEqual([]);
    driver.up();
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual(['pane-pan']);
    expect(log.some((entry) => entry.startsWith('minimap-pan'))).toBe(false);
  });

  it('reads an option when a sample arrives, so a change rebinds nothing', () => {
    const { driver, injector, state } = setup(all);
    const panOnDrag = signal<boolean | number[]>(false);
    injector.get(FlowOptions).connect({ panOnDrag });
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual([]);
    driver.up();
    panOnDrag.set(true);
    driver.down(at(0));
    driver.move(at(10));
    expect(state.active()).toEqual(['pane-pan']);
  });
});

describe('an interrupted gesture', () => {
  /** Moves node `a` in one live transaction. */
  class Move implements FlowGesture {
    readonly name = 'node-drag';
    readonly priority = 30;
    private readonly transactions = inject(FlowTransactions);
    recognize(): GestureClaim {
      return {
        start: () => {
          const live = this.transactions.begin({ gesture: 'node-drag' });
          return {
            move: ({ flow }) => {
              live.update({ nodeChanges: [{ type: 'position', id: 'a', position: flow }] });
            },
            end: () => {
              live.commit();
            },
            cancel: () => {
              live.rollback();
            },
          };
        },
      };
    }
  }

  it('undoes its live transaction when the browser takes the pointer', () => {
    const { driver, injector, state, clock } = setup([Move], {
      overrides: [
        { provide: NodesState, useClass: FakeNodesState },
        { provide: EdgesState, useClass: FakeEdgesState },
        { provide: FlowTransactions, useClass: FakeTransactions },
      ],
    });
    const nodes = injector.get(NodesState);
    nodes.setNodes([testNode('a', 5, 5)]);
    driver.down(at(0), nodeA);
    driver.move(at(100), nodeA);
    // Read right after the sample, without waiting for anything.
    expect(nodes.node('a')?.position).toEqual(at(100));
    driver.cancel();
    expect(nodes.node('a')?.position).toEqual({ x: 5, y: 5 });
    expect(state.active()).toEqual([]);
    expect(state.pointerDown()).toBe(false);
    expect(clock.waiting).toBe(0);
  });
});

describe('what happens to a part', () => {
  const heard = (kinds: readonly TargetEvent['part']['kind'][], pipeline: InputPipeline): string[] => {
    const events: string[] = [];
    for (const kind of kinds)
      for (const type of ['click', 'double-click', 'context-menu', 'enter', 'move', 'leave'] as const)
        pipeline.onTarget(kind, type, ({ part }) => events.push(`${part.kind} ${type}`));
    return events;
  };

  it('is a click when the pointer did not move, and none after a drag', () => {
    const { driver, pipeline } = setup(all);
    const events = heard(['node', 'pane'], pipeline);
    driver.down(at(0), nodeA);
    driver.up();
    driver.down(at(0), nodeA);
    driver.move(at(10), nodeA);
    driver.up();
    expect(events.filter((event) => event.endsWith('click'))).toEqual(['node click']);
  });

  it('is reported for the part and for its node, and for the pane only when the pane was hit', () => {
    const { driver, pipeline } = setup([]);
    const events = heard(['handle', 'node', 'edge', 'pane'], pipeline);
    for (const target of [handleA, edgeE, undefined]) {
      driver.down(at(0), target);
      driver.up();
    }
    expect(events).toEqual(['handle click', 'node click', 'edge click', 'pane click']);
  });

  it('is no click when the pointer came up on another part', () => {
    const { driver, pipeline } = setup([]);
    const events = heard(['node', 'pane', 'edge'], pipeline);
    driver.down(at(0), nodeA);
    driver.up(edgeE);
    expect(events).toEqual([]);
  });

  it('is a double click after two clicks in a short time, which the gestures get first', () => {
    const { driver, pipeline, clock } = setup([gesture('double-click-zoom', { claim: () => null, consumes: true })]);
    const events = heard(['pane'], pipeline);
    const press = (x = 0): void => {
      driver.down(at(x));
      driver.up();
    };
    press();
    press();
    expect(events).toEqual(['pane click', 'pane click', 'pane double-click']);
    expect(outcome()).toEqual(['double-click-zoom double-click']);
    press();
    clock.advance(600);
    press();
    press(100);
    expect(events.filter((event) => event === 'pane double-click')).toHaveLength(1);
  });

  it('is a context menu for the right button, unless the right button pans the pane', () => {
    const right = { button: 2 };
    const menu = setup(all);
    const events = heard(['pane', 'node'], menu.pipeline);
    menu.driver.down(at(0), undefined, right);
    menu.driver.up(undefined, right);
    menu.driver.down(at(0), undefined, { button: 1 });
    menu.driver.up(undefined, { button: 1 });
    expect(events).toEqual(['pane context-menu']);

    const panning = setup(all, { options: { panOnDrag: [2] } });
    const others = heard(['pane', 'node'], panning.pipeline);
    for (const target of [undefined, nodeA]) {
      panning.driver.down(at(0), target, right);
      panning.driver.up(undefined, right);
    }
    expect(others).toEqual(['node context-menu']);
  });

  it('is entered, moved over and left, and not while a gesture has the pointer', () => {
    const { driver, pipeline } = setup(all);
    const events = heard(['node', 'handle', 'pane'], pipeline);
    const stop = pipeline.onTarget('node', 'move', () => events.push('stopped'));
    stop();
    driver.move(at(0), undefined);
    driver.move(at(1), nodeA);
    driver.move(at(2), handleA);
    driver.move(at(3), edgeE);
    expect(events).toEqual([
      ...['pane enter', 'pane move'],
      ...['pane leave', 'node enter', 'node move'],
      ...['handle enter', 'handle move', 'node move'],
      ...['handle leave', 'node leave'],
    ]);
    events.length = 0;
    driver.down(at(0), nodeA);
    driver.move(at(10), nodeA);
    expect(events).toEqual([]);
    driver.up();
    driver.move(at(0), undefined, touch());
    expect(events).toEqual([]);
  });
});

describe('a sample', () => {
  it('goes to the keys as well, in the scope of the option', () => {
    const seen: unknown[] = [];
    const document = setup([]);
    const stop = document.pipeline.onKey((sample) => seen.push(sample?.key));
    document.driver.key('a');
    stop();
    document.driver.key('b');
    const element = setup([], { options: { keyScope: 'element' } });
    element.pipeline.onKey((sample) => seen.push(sample?.key));
    element.driver.key('c');
    element.driver.key('d', true, { target: nodeA });
    expect(seen).toEqual(['a', 'd']);
  });

  it('needs no element, and nothing is at a point then', () => {
    const { pipeline } = setup([]);
    expect(pipeline.hitTest(at(0)).part).toEqual({ kind: 'root' });
  });
});
