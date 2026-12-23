/** Gestures without a browser: the sample driver and the manual clock. */
import { Injector, createEnvironmentInjector, runInInjectionContext, type EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowModel, type FlowNode, type FlowOptions } from '../flow/model';
import { Lasso } from '../gestures/lasso';
import { GestureSet, builtInGestures, provideFlowGesture } from '../gestures/provide';
import { Arbiter } from './arbiter';
import { ManualClock } from './clock';
import { createDriver, onNode, target } from './driver';
import { listenKeys } from './keys';
import { findHandle } from './math';
import { Registry } from './registry';
import { MARQUEE_RULES, NODE_DRAG_RULES, PAN_RULES, admit, type AdmissionRule, type RuleInput } from './rules';
import type { FlowGesture, PartRef, PointerSample } from './types';

const nodes: FlowNode[] = [
  { id: 'a', position: { x: 100, y: 100 }, type: 'input' },
  { id: 'b', position: { x: 100, y: 300 } },
];

function setup(options: Partial<FlowOptions> = {}, extra: FlowGesture[] = []) {
  const flow = new FlowModel({ nodes, options });
  const events: string[] = [];
  flow.emit = (name) => events.push(name);
  const clock = new ManualClock();
  const arbiter = new Arbiter(flow, clock, [...builtInGestures(), ...extra]);
  return { flow, events, clock, arbiter, pointer: createDriver(arbiter, () => flow.viewport()) };
}

const handle = (nodeId: string, type: 'source' | 'target') => {
  const part: PartRef = { kind: 'handle', nodeId, handleId: null, type };
  return target({ part, owner: { kind: 'node', id: nodeId }, boundaries: ['nodrag', 'nopan'] });
};

describe('arbiter', () => {
  it('a release before the threshold is a click', () => {
    const { flow, arbiter, pointer, events } = setup();
    pointer.down(10, 10);
    pointer.move(10.5, 10);
    pointer.up(10.5, 10);
    expect(events).toEqual(['pane-click']);
    expect(arbiter.takeClickSuppression()).toBe(false);
    expect(flow.viewport().x).toBe(0);
  });

  it('pans once the threshold is crossed, and exposes the state', () => {
    const { flow, arbiter, pointer, events } = setup();
    pointer.down(10, 10);
    expect(arbiter.state.pointerDown()).toBe(true);
    pointer.move(110, 60);
    expect(arbiter.state.panning()).toBe(true);
    expect(flow.viewport()).toEqual({ x: 100, y: 50, zoom: 1 });
    pointer.up(110, 60);
    expect(arbiter.state.active()).toEqual([]);
    expect(events).toEqual([]);
  });

  it('touch never sets the panning state', () => {
    const { arbiter, pointer } = setup();
    pointer.down(10, 10, { type: 'touch' });
    pointer.move(50, 50);
    expect(arbiter.state.active()).toEqual(['pane-pan']);
    expect(arbiter.state.panning()).toBe(false);
  });

  it('a wheel runs beside a node drag and not beside a marquee', () => {
    const drag = setup();
    drag.pointer.down(110, 110, { target: onNode('a') });
    drag.pointer.move(130, 130);
    expect(drag.pointer.wheel(100)).toBe(true);
    const marquee = setup();
    marquee.flow.key({ type: 'down', key: 'Shift' } as never);
    marquee.pointer.down(0, 0);
    marquee.pointer.move(50, 50);
    expect(marquee.pointer.wheel(100)).toBe(false);
  });

  it('a long press competes with the pan, on the manual clock', () => {
    const held = setup({}, [new Lasso()]);
    held.pointer.down(10, 10, { type: 'touch' });
    held.clock.advance(299);
    expect(held.arbiter.state.active()).toEqual([]);
    held.clock.advance(1);
    expect(held.arbiter.state.selecting()).toBe(true);
    const moved = setup({}, [new Lasso()]);
    moved.pointer.down(10, 10, { type: 'touch' });
    moved.pointer.move(60, 10);
    moved.clock.advance(500);
    expect(moved.arbiter.state.active()).toEqual(['pane-pan']);
    expect(moved.clock.pending).toBe(0);
  });

  it('a lasso selects the nodes it surrounds', () => {
    const { flow, pointer } = setup({}, [new Lasso()]);
    pointer.down(50, 50, { modifiers: { alt: true } });
    for (const [x, y] of [[300, 50], [300, 200], [50, 200]] as const) pointer.move(x, y);
    expect([...flow.selectedIds()]).toEqual(['a']);
  });

  it('a gesture with the same name replaces the built-in one', () => {
    const none: FlowGesture = { name: 'pane-pan', priority: 0, alongside: '*', recognize: () => null };
    const { flow, pointer } = setup({}, [none]);
    pointer.down(10, 10);
    pointer.move(100, 100);
    expect(flow.viewport().x).toBe(0);
  });

  it('pointercancel cancels the session and clears its state', () => {
    const { flow, arbiter, pointer } = setup();
    pointer.down(175, 140, { target: handle('a', 'source') });
    pointer.move(175, 200);
    expect(arbiter.state.connecting()).toBe(true);
    pointer.cancel();
    expect(flow.connection()).toBeNull();
    expect(flow.edges()).toEqual([]);
    expect(arbiter.state.pointerDown()).toBe(false);
  });

  it('a node deleted in the middle of its drag stops the auto-pan', () => {
    const { flow, clock, pointer } = setup();
    pointer.down(110, 110, { target: onNode('a') });
    pointer.move(799, 300);
    clock.advance(48);
    const panned = flow.viewport().x;
    expect(panned).toBeLessThan(0);
    flow.nodes.set([]);
    clock.advance(100);
    const after = flow.viewport().x;
    clock.advance(100);
    expect(flow.viewport().x).toBe(after);
    pointer.up(799, 300);
    expect(clock.pending).toBe(0);
  });
});

describe('the conflicts upstream settles with special cases', () => {
  const input = (more: Partial<PointerSample>, options: Partial<FlowOptions> = {}, selectionKey = false): RuleInput => ({
    sample: {
      pointerType: 'mouse',
      button: 0,
      isPrimary: true,
      modifiers: { shift: false, ctrl: false, meta: false, alt: false },
      target: target(),
      ...more,
    } as PointerSample,
    options: new FlowModel({ options }).options(),
    selectionKey,
    panKey: false,
  });
  const rule = (rules: readonly AdmissionRule[], i: RuleInput) => [admit(rules, i).id, admit(rules, i).accept];

  it('middle-button pan over a node', () => {
    const over = input({ button: 1, target: onNode('a') });
    expect(rule(PAN_RULES, over)).toEqual(['middle-button-pans-over-element', true]);
    expect(rule(NODE_DRAG_RULES, over)).toEqual(['primary-button-only', false]);
    const { flow, pointer } = setup();
    pointer.down(110, 110, { button: 1, target: onNode('a') });
    pointer.move(150, 150);
    expect(flow.viewport().x).toBe(40);
    expect(flow.node('a')?.position.x).toBe(100);
  });

  it('right-button pan against the context menu', () => {
    const still = setup({ panOnDrag: [1, 2] });
    still.pointer.down(10, 10, { button: 2 });
    still.pointer.up(10, 10);
    expect(still.events).toEqual(['pane-context-menu']);
    const panned = setup({ panOnDrag: [1, 2] });
    panned.pointer.down(10, 10, { button: 2 });
    panned.pointer.move(60, 10);
    panned.pointer.up(60, 10);
    expect(panned.events).toEqual([]);
    expect(panned.flow.viewport().x).toBe(50);
  });

  it('touch pans while the primary mouse button is reserved for the marquee', () => {
    const options = { panOnDrag: [1, 2], selectionOnDrag: true };
    const touch = input({ pointerType: 'touch' }, options);
    expect(rule(PAN_RULES, touch)).toEqual(['touch-pans-while-primary-button-marquees', true]);
    expect(rule(MARQUEE_RULES, touch)).toEqual(['touch-pans-while-primary-button-marquees', false]);
    expect(rule(PAN_RULES, input({}, options))[1]).toBe(false);
    expect(rule(MARQUEE_RULES, input({}, options))).toEqual(['selection-on-drag-marquees-on-pane', true]);
    expect(rule(MARQUEE_RULES, input({ pointerType: 'touch' }, options, true))[1]).toBe(true);
  });

  it('a pinch during a connection does not abort it', () => {
    const { flow, arbiter, pointer } = setup();
    pointer.down(175, 140, { type: 'touch', target: handle('a', 'source') });
    pointer.move(175, 200);
    pointer.down(400, 400, { id: 2, type: 'touch' });
    pointer.move(500, 500, { id: 2 });
    expect(arbiter.state.active()).toEqual(['connect']);
    expect(flow.viewport().zoom).toBe(1);
    pointer.up(175, 300, { id: 1 });
    expect(flow.edges().map((e) => e.id)).toEqual(['xy-edge__a-b']);
  });

  it('a pan and a node drag become a pinch when a second finger lands', () => {
    for (const first of [target(), onNode('a')]) {
      const { flow, arbiter, pointer } = setup();
      pointer.down(100, 100, { type: 'touch', target: first });
      pointer.move(100, 130);
      const moved = flow.node('a')?.position;
      pointer.down(300, 130, { id: 2, type: 'touch' });
      expect(arbiter.state.active()).toEqual(['pinch']);
      pointer.move(500, 130, { id: 2 });
      expect(flow.viewport().zoom).toBe(2);
      expect(flow.node('a')?.position).toEqual(moved);
      pointer.up(500, 130, { id: 2 });
      pointer.move(900, 900);
      expect(arbiter.state.active()).toEqual([]);
      expect(flow.viewport().zoom).toBe(2);
    }
  });

  it('the click after a drag is swallowed once', () => {
    const { arbiter, pointer } = setup();
    pointer.down(110, 110, { target: onNode('a') });
    pointer.move(140, 140);
    pointer.up(140, 140);
    expect(arbiter.takeClickSuppression()).toBe(true);
    expect(arbiter.takeClickSuppression()).toBe(false);
  });

  it('a drag that starts on an input inside a node', () => {
    const editable = onNode('a', { editable: true });
    expect(rule(NODE_DRAG_RULES, input({ target: editable }))).toEqual(['input-without-nodrag-drags-node', true]);
    const excluded = onNode('a', { editable: true, boundaries: ['nodrag', 'nopan'] });
    expect(rule(NODE_DRAG_RULES, input({ target: excluded }))).toEqual(['nodrag-boundary', false]);
    const { flow, pointer } = setup();
    pointer.down(110, 110, { target: excluded });
    pointer.move(150, 150);
    expect(flow.node('a')?.position.x).toBe(100);
    expect(flow.viewport().x).toBe(0);
  });
});

describe('handle hit testing from geometry', () => {
  const from = { nodeId: 'a', handleId: null, type: 'source' } as const;
  const stacked: FlowNode[] = [
    { id: 'x', position: { x: 0, y: 100 }, type: 'output' },
    { id: 'y', position: { x: 0, y: 60 }, type: 'input' },
  ];

  it('prefers the opposite type when two handles share a place', () => {
    // x has a target at (75,100), y a source at (75,100); 10 px away neither is under the pointer.
    expect(findHandle(stacked, { x: 85, y: 100 }, from, 20)?.ref.nodeId).toBe('x');
  });

  it('takes the topmost handle under the pointer, and nothing outside the radius', () => {
    expect(findHandle(stacked, { x: 76, y: 101 }, from, 20)?.ref.nodeId).toBe('y');
    expect(findHandle(stacked, { x: 200, y: 200 }, from, 20)).toBeNull();
  });
});

describe('registry, keys and providers', () => {
  it('resolves part, owner and boundaries from the event path', () => {
    const registry = new Registry();
    const root = document.createElement('div');
    root.innerHTML = '<div><span class="nowheel"><input /></span></div>';
    const node = root.firstElementChild as Element;
    registry.register(node, { kind: 'node', id: 'a' });
    const path = [root.querySelector('input'), root.querySelector('span'), node, root] as Element[];
    const resolved = registry.resolve(path, root);
    expect(resolved.owner).toEqual({ kind: 'node', id: 'a' });
    expect(resolved.editable).toBe(true);
    expect([...resolved.boundaries]).toEqual(['nowheel']);
    expect(resolved.matches('.nowheel')).toBe(true);
  });

  it('one key listener set per document, removed with the last flow', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const calls: number[] = [];
    const first = listenKeys(document, () => calls.push(1));
    const second = listenKeys(document, () => calls.push(2));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    expect(calls).toEqual([1, 2]);
    expect(add).toHaveBeenCalledTimes(2);
    first();
    expect(remove).not.toHaveBeenCalled();
    second();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('adds and replaces gestures with providers only, across injector levels', () => {
    class Replacement implements FlowGesture {
      readonly name = 'pane-pan';
      readonly priority = 10;
      readonly alongside = '*' as const;
    }
    const root = createEnvironmentInjector(provideFlowGesture(Lasso), TestBed.inject(Injector) as EnvironmentInjector);
    const child = createEnvironmentInjector(provideFlowGesture(Replacement), root);
    const all = runInInjectionContext(child, () => child.get(GestureSet).all());
    expect(all.map((g) => g.constructor)).toEqual([Lasso, Replacement]);
  });
});
