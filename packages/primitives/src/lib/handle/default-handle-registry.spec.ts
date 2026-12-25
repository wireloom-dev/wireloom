import { computed, type Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FlowDiagnostics, FlowMeasurer, HandleRegistry } from '../contracts';
import { createFlowInjector, provideFake } from '../testing-internal';
import type { HandleDescriptor } from '../types';

const yes = () => true;

function handle(nodeId: string, id: string | null, type: HandleDescriptor['type'] = 'source'): HandleDescriptor {
  return {
    nodeId,
    id,
    type,
    element: document.createElement('i'),
    position: () => 'top',
    connectable: yes,
    connectableStart: yes,
    connectableEnd: yes,
    isValidConnection: () => undefined,
  };
}

function setup() {
  const asked: string[] = [];
  const injector: Injector = createFlowInjector(
    provideFake(FlowMeasurer, {
      request: (ids) => asked.push(`request ${String(ids)}`),
      flush: () => asked.push('flush'),
    }),
    provideFake(FlowDiagnostics, { report: (code, message) => asked.push(`${code}: ${message}`) }),
  );
  return { registry: injector.get(HandleRegistry), take: () => asked.splice(0) };
}

describe('DefaultHandleRegistry', () => {
  it('has the handles by node, type and id, in the order they came', () => {
    const { registry } = setup();
    const [a, b, c, other] = [
      handle('n', 'a'),
      handle('n', 'a', 'target'),
      handle('n', null),
      handle('m', 'a'),
    ] as const;
    for (const each of [a, b, c, other]) registry.register(each);
    expect(registry.handlesOf('n')).toEqual([a, b, c]);
    expect(registry.handlesOf('m')).toEqual([other]);
    expect(registry.handlesOf('nobody')).toEqual([]);
    expect(registry.handle({ nodeId: 'n', handleId: 'a', type: 'target' })).toBe(b);
    expect(registry.handle({ nodeId: 'n', handleId: null, type: 'source' })).toBe(c);
    expect(registry.handle({ nodeId: 'n', handleId: null, type: 'target' })).toBeUndefined();
    expect(registry.handle({ nodeId: 'nobody', handleId: 'a', type: 'source' })).toBeUndefined();
  });

  it('is followed per node, also by a reader who came before the first handle and after the last', () => {
    const { registry } = setup();
    let runs = 0;
    const first = computed(() => {
      runs += 1;
      return registry.handlesOf('n').map(({ id }) => id);
    });
    const one = computed(() => registry.handle({ nodeId: 'n', handleId: 'a', type: 'source' })?.id);
    expect([first(), one()]).toEqual([[], undefined]);
    const end = registry.register(handle('n', 'a'));
    expect([first(), one()]).toEqual([['a'], 'a']);
    const before = runs;
    registry.register(handle('m', 'x'))();
    expect([first(), runs]).toEqual([['a'], before]);
    end();
    expect([first(), one()]).toEqual([[], undefined]);
    registry.register(handle('n', 'b'));
    expect(first()).toEqual(['b']);
  });

  it('has the node measured for each handle that comes, and right after the render when one goes', () => {
    const { registry, take } = setup();
    TestBed.tick();
    const ends = [registry.register(handle('n', 'a')), registry.register(handle('n', 'b'))];
    TestBed.tick();
    expect(take()).toEqual(['request n', 'request n']);
    for (const end of ends) end();
    expect(take()).toEqual([]);
    TestBed.tick();
    expect(take()).toEqual(['request n', 'flush']);
    ends[0]?.();
    TestBed.tick();
    expect(take()).toEqual([]);
  });

  it('replaces a handle with the same type and id, reports it, and has the first one back when the second goes', () => {
    const { registry, take } = setup();
    const [first, second] = [handle('n', null), handle('n', null)];
    registry.register(first);
    const end = registry.register(second);
    expect(registry.handlesOf('n')).toEqual([second]);
    expect(registry.handle({ nodeId: 'n', handleId: null, type: 'source' })).toBe(second);
    take();
    TestBed.tick();
    expect(take()).toEqual([
      expect.stringMatching(/^duplicate-handle: Node "n" has several source handles without an/),
    ]);
    end();
    expect(registry.handlesOf('n')).toEqual([first]);
  });

  it('counts the last of several doubles, in the place of the first, whichever of them goes', () => {
    const { registry } = setup();
    const [a, b, c, other] = [handle('n', 'x'), handle('n', 'x'), handle('n', 'x'), handle('n', 'y')] as const;
    const ends = [a, other, b, c].map((each) => registry.register(each));
    const list = computed(() => registry.handlesOf('n'));
    expect(list()).toEqual([c, other]);
    // The same list for every reader, as long as nothing changes.
    expect(registry.handlesOf('n')).toBe(list());
    ends[0]?.();
    expect(list()).toEqual([other, c]);
    ends[3]?.();
    expect(list()).toEqual([other, b]);
    ends[2]?.();
    expect(list()).toEqual([other]);
  });

  it('does not report two handles that swap their ids', () => {
    const { registry, take } = setup();
    const ends = [registry.register(handle('n', 'a')), registry.register(handle('n', 'b'))];
    for (const [index, id] of ['b', 'a'].entries()) {
      ends[index]?.();
      registry.register(handle('n', id));
    }
    TestBed.tick();
    expect(take().filter((entry) => entry.startsWith('duplicate'))).toEqual([]);
  });
});
