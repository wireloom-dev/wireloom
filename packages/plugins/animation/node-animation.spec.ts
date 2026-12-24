import { Component, ViewEncapsulation, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Wireloom, provideFlow } from '@wireloom/core';
import { Animating, Page, open, stubReducedMotion } from './animation-page.test-d';
import { easeLinear, injectNodeAnimation } from './public-api';

const linear = { duration: 100, ease: easeLinear };
const toRight = [{ id: 'a', position: { x: 100, y: 0 } }];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('animateNodes()', () => {
  it('has every node at its target when the clock has advanced by the duration', async () => {
    const { page, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes(
      [
        { id: 'a', position: { x: 100, y: 40 } },
        { id: 'b', position: { x: 50, y: 200 } },
        { id: 'nowhere', position: { x: 1, y: 1 } },
      ],
      linear,
    );
    expect(page.animation.running()).toBe(true);
    clock.advance(48);
    expect(position('a')).toEqual({ x: 48, y: 19.2 });
    expect(committed).toEqual([]);
    clock.advance(52);
    expect(position('a')).toEqual({ x: 100, y: 40 });
    expect(position('b')).toEqual({ x: 50, y: 200 });
    await expect(done).resolves.toBe(true);
    expect(page.animation.running()).toBe(false);
    expect(clock.scheduled).toBe(0);
    expect(committed.map(({ meta }) => [meta.origin, meta.label])).toEqual([['api', 'animate nodes']]);
  });

  it('is one step back to where the nodes were', async () => {
    const { page, flow, clock, position, committed } = await open(Animating);
    void page.animation.animateNodes(toRight);
    clock.advance(300);
    const [step] = committed;
    if (!step) throw new Error('Nothing was committed.');
    flow.runtime.transactions.commit(step.inverse, { origin: 'history' });
    expect(position('a')).toEqual({ x: 0, y: 0 });
  });

  it('passes on the nodes of the application as targets', async () => {
    const { page, clock, position } = await open(Animating);
    const done = page.animation.animateNodes(page.nodes().map((node) => ({ ...node, position: { x: 7, y: 7 } })));
    clock.advance(300);
    await expect(done).resolves.toBe(true);
    expect(position('c')).toEqual({ x: 7, y: 7 });
    expect(page.nodes()[2]?.position).toEqual({ x: 7, y: 7 });
  });

  it('commits nothing when every node is where it should be', async () => {
    const { page, clock, committed } = await open(Animating);
    await expect(page.animation.animateNodes([{ id: 'a', position: { x: 0, y: 0 } }])).resolves.toBe(true);
    await expect(page.animation.animateNodes([])).resolves.toBe(true);
    expect(page.animation.running()).toBe(false);
    expect(clock.scheduled).toBe(0);
    expect(committed).toEqual([]);
  });

  it('moves at once with a duration of 0', async () => {
    const { page, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes(toRight, { duration: 0 });
    expect(position('a')).toEqual({ x: 100, y: 0 });
    expect(committed).toHaveLength(1);
    expect(clock.scheduled).toBe(0);
    await expect(done).resolves.toBe(true);
  });

  it('takes back every step on cancel()', async () => {
    const { page, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    clock.advance(48);
    page.animation.cancel();
    page.animation.cancel();
    expect(position('a')).toEqual({ x: 0, y: 0 });
    await expect(done).resolves.toBe(false);
    expect(page.animation.running()).toBe(false);
    expect(clock.scheduled).toBe(0);
    expect(committed).toEqual([]);
  });

  it('adds a second call to the transaction that runs', async () => {
    const { page, clock, position, committed } = await open(Animating);
    const first = page.animation.animateNodes([...toRight, { id: 'b', position: { x: 100, y: 200 } }], linear);
    clock.advance(48);
    const second = page.animation.animateNodes([{ id: 'a', position: { x: 48, y: 100 } }], linear);
    clock.advance(52);
    // b keeps its way and its time, a goes on from where it was.
    expect(position('b')).toEqual({ x: 100, y: 200 });
    expect(position('a')).toEqual({ x: 48, y: 52 });
    await expect(first).resolves.toBe(false);
    expect(committed).toEqual([]);
    clock.advance(48);
    await expect(second).resolves.toBe(true);
    expect(committed).toHaveLength(1);
    expect(committed[0]?.inverse.nodeChanges.map(({ id }) => id).sort()).toEqual(['a', 'b']);
  });

  it('keeps the first call true when a second one has other nodes', async () => {
    const { page, clock } = await open(Animating);
    const first = page.animation.animateNodes(toRight, linear);
    const second = page.animation.animateNodes([{ id: 'b', position: { x: 9, y: 9 } }], linear);
    clock.advance(100);
    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
  });

  it('moves at once in a second call with a duration of 0, while the first goes on', async () => {
    const { page, clock, position } = await open(Animating);
    const first = page.animation.animateNodes(toRight, linear);
    const second = page.animation.animateNodes([{ id: 'b', position: { x: 9, y: 9 } }], { duration: 0 });
    expect(position('b')).toEqual({ x: 9, y: 9 });
    await expect(second).resolves.toBe(true);
    clock.advance(100);
    await expect(first).resolves.toBe(true);
    expect(position('a')).toEqual({ x: 100, y: 0 });
  });

  it.each(['a', 'b'])(
    'puts all at their targets when somebody drags %s, which is on its way or has arrived',
    async (id) => {
      const { page, flow, clock, position, committed } = await open(Animating);
      const done = page.animation.animateNodes([{ id: 'a', position: { x: 100, y: 0 } }], {
        duration: 200,
        ease: easeLinear,
      });
      const short = page.animation.animateNodes([{ id: 'b', position: { x: 100, y: 200 } }], linear);
      clock.advance(128);
      await expect(short).resolves.toBe(true);
      const before = position(id);
      await flow.node(id).drag({ x: 0, y: 50 });
      await expect(done).resolves.toBe(true);
      expect(page.animation.running()).toBe(false);
      // The animation is committed first, then the drag: undo takes back the drag before the animation.
      expect(committed.map(({ meta }) => meta.label)[0]).toBe('animate nodes');
      expect(committed).toHaveLength(2);
      expect(position(id).y).toBeGreaterThan(before.y);
      expect(position(id === 'a' ? 'b' : 'a').x).toBe(100);
      expect(clock.scheduled).toBe(0);
    },
  );

  it('leaves a node alone that somebody drags when it is called', async () => {
    const { page, flow, clock } = await open(Animating);
    flow.runtime.nodes.updateNode('a', { dragging: true });
    const done = page.animation.animateNodes([...toRight, { id: 'b', position: { x: 1, y: 1 } }], linear);
    clock.advance(100);
    await expect(done).resolves.toBe(false);
    expect(flow.runtime.nodes.node('a')?.position).toEqual({ x: 0, y: 0 });
    expect(flow.runtime.nodes.node('b')?.position).toEqual({ x: 1, y: 1 });
  });

  it('leaves a node alone that another live transaction writes', async () => {
    const { page, flow, position } = await open(Animating);
    const live = flow.runtime.transactions.begin({});
    live.update({ nodeChanges: [{ id: 'a', type: 'position', position: { x: 5, y: 5 } }] });
    await expect(page.animation.animateNodes(toRight)).resolves.toBe(false);
    expect(position('a')).toEqual({ x: 5, y: 5 });
    live.rollback();
  });

  it('goes on when somebody selects a node or writes its data', async () => {
    const { page, flow, clock } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    flow.runtime.nodes.updateNodeData('a', { label: 'new' });
    flow.runtime.transactions.commit({ nodeChanges: [{ id: 'a', type: 'select', selected: true }] });
    expect(page.animation.running()).toBe(true);
    clock.advance(100);
    await expect(done).resolves.toBe(true);
  });

  it('ends at once when an animated node is deleted, and the deletion comes after it', async () => {
    const { page, flow, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes([...toRight, { id: 'b', position: { x: 1, y: 1 } }], linear);
    clock.advance(48);
    await flow.node('a').delete();
    await expect(done).resolves.toBe(true);
    expect(position('b')).toEqual({ x: 1, y: 1 });
    const labels = committed.map(({ meta }) => meta.label);
    expect(labels.indexOf('animate nodes')).toBeLessThan(labels.indexOf('delete'));
    expect(flow.nodeIds()).toEqual(['b', 'c']);
    expect(clock.scheduled).toBe(0);
  });

  it('drops a node that the array of the application no longer has, and goes on', async () => {
    const { page, fixture, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes([...toRight, { id: 'b', position: { x: 1, y: 1 } }], linear);
    clock.advance(48);
    page.nodes.update((nodes) => nodes.filter(({ id }) => id !== 'a'));
    await fixture.whenStable();
    clock.advance(52);
    await expect(done).resolves.toBe(false);
    expect(position('b')).toEqual({ x: 1, y: 1 });
    expect(committed).toHaveLength(1);
  });

  it('takes itself back when the application undoes during it', async () => {
    const { page, flow, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    clock.advance(48);
    flow.runtime.transactions.commit(
      { nodeChanges: [{ id: 'a', type: 'position', position: { x: -5, y: -5 } }] },
      { origin: 'history' },
    );
    await expect(done).resolves.toBe(false);
    expect(position('a')).toEqual({ x: -5, y: -5 });
    expect(committed.map(({ meta }) => meta.origin)).toEqual(['history']);
  });

  it('is left as a handler of the application decides when that writes during a frame', async () => {
    const { page, flow, clock, position, committed } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    const stop = flow.runtime.events.on('nodeChanges', () => {
      stop();
      page.animation.cancel();
    });
    clock.advance(16);
    await expect(done).resolves.toBe(false);
    expect(position('a')).toEqual({ x: 0, y: 0 });
    expect(committed).toEqual([]);
    expect(clock.scheduled).toBe(0);
  });

  it('proposes each step of a controlled flow to the application', async () => {
    const { page, flow, clock, position, committed } = await open(Animating, (one) => {
      one.controlled.set(true);
    });
    const proposed: number[] = [];
    flow.runtime.events.on('nodeChanges', (changes) => {
      for (const change of changes.toArray()) {
        if (change.type === 'position' && change.position) proposed.push(change.position.x);
      }
    });
    const done = page.animation.animateNodes(toRight, linear);
    clock.advance(100);
    await expect(done).resolves.toBe(true);
    expect(proposed.at(-1)).toBe(100);
    expect(proposed.length).toBeGreaterThan(3);
    expect(position('a')).toEqual({ x: 0, y: 0 });
    expect(committed).toEqual([]);
    proposed.length = 0;
    void page.animation.animateNodes(toRight, linear);
    clock.advance(48);
    page.animation.cancel();
    expect(proposed.at(-1)).toBe(0);
  });

  it('applies the end state at once with prefers-reduced-motion', async () => {
    stubReducedMotion(true);
    const { page, clock, position } = await open(Animating);
    expect(page.animation.reducedMotion()).toBe(true);
    const done = page.animation.animateNodes(toRight);
    expect(position('a')).toEqual({ x: 100, y: 0 });
    expect(clock.scheduled).toBe(0);
    await expect(done).resolves.toBe(true);
  });

  it('arrives when the person asks for less motion on the way', async () => {
    const motion = stubReducedMotion();
    const { page, clock, position } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    clock.advance(16);
    motion.set(false);
    expect(page.animation.running()).toBe(true);
    motion.set(true);
    expect(position('a')).toEqual({ x: 100, y: 0 });
    await expect(done).resolves.toBe(true);
    expect(clock.scheduled).toBe(0);
  });

  it('asks for nothing more and throws nothing when the whole page is destroyed on the way', async () => {
    const motion = stubReducedMotion();
    const errors = vi.spyOn(console, 'error');
    const { page, fixture, clock } = await open(Animating);
    const done = page.animation.animateNodes(toRight, linear);
    clock.advance(16);
    fixture.destroy();
    // The services of this flow end before the component that holds them, so nothing can be written.
    await expect(done).resolves.toBe(false);
    expect(clock.scheduled).toBe(0);
    expect(motion.listeners()).toBe(0);
    expect(errors).not.toHaveBeenCalled();
    await expect(page.animation.animateNodes(toRight)).resolves.toBe(false);
  });

  it('puts the nodes at their targets when its last caller is destroyed on the way', async () => {
    @Component({ selector: 'app-mover', template: '', encapsulation: ViewEncapsulation.None })
    class Mover {
      readonly animation = injectNodeAnimation();
    }
    @Component({
      imports: [Mover, Wireloom],
      providers: [provideFlow()],
      template: `<wire-loom [(nodes)]="nodes" />
        @if (mover()) {
          <app-mover />
        }`,
      encapsulation: ViewEncapsulation.None,
    })
    class WithMover extends Page {
      readonly mover = signal(true);
    }
    const { page, fixture, clock, position, committed } = await open(WithMover);
    const mover = fixture.debugElement.query((element) => element.name === 'app-mover').componentInstance as Mover;
    const done = mover.animation.animateNodes(toRight, linear);
    clock.advance(16);
    page.mover.set(false);
    await fixture.whenStable();
    await expect(done).resolves.toBe(true);
    expect(position('a')).toEqual({ x: 100, y: 0 });
    expect(page.nodes()[0]?.position).toEqual({ x: 100, y: 0 });
    expect(committed).toHaveLength(1);
    expect(clock.scheduled).toBe(0);
    await expect(mover.animation.animateNodes(toRight)).resolves.toBe(false);
  });

  it('is shared by every caller of a flow, and ends with the last of them', async () => {
    @Component({
      selector: 'app-second',
      template: '',
      encapsulation: ViewEncapsulation.None,
    })
    class Second {
      readonly animation = injectNodeAnimation();
    }
    @Component({
      imports: [Second, Wireloom],
      providers: [provideFlow()],
      template: `<wire-loom [(nodes)]="nodes" />
        @if (second()) {
          <app-second />
        }`,
      encapsulation: ViewEncapsulation.None,
    })
    class Two extends Page {
      readonly animation = injectNodeAnimation();
      readonly second = signal(true);
    }
    const { page, fixture, clock, committed } = await open(Two);
    const other = fixture.debugElement.query((element) => element.name === 'app-second').componentInstance as Second;
    expect(other.animation).toBe(page.animation);
    const done = other.animation.animateNodes(toRight, linear);
    page.second.set(false);
    await fixture.whenStable();
    expect(page.animation.running()).toBe(true);
    clock.advance(100);
    await expect(done).resolves.toBe(true);
    expect(committed).toHaveLength(1);
    TestBed.resetTestingModule();
  });
});
