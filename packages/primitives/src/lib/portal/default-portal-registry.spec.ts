import { Injector, computed, type TemplateRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PortalRegistry, type PortalEntry } from '../contracts';
import { createFlowInjector } from '../testing-internal';

/** The registry only hands entries on, so a name is enough to tell them apart. */
const entry = (name: string): PortalEntry => ({
  template: { name } as unknown as TemplateRef<unknown>,
  injector: TestBed.inject(Injector),
});

describe('DefaultPortalRegistry', () => {
  it('keeps the entries of each layer in the order they were added', () => {
    const registry = createFlowInjector().get(PortalRegistry);
    const [a, b, c] = [entry('a'), entry('b'), entry('c')];
    registry.add('root', a);
    registry.add('edge-labels', b);
    registry.add('root', c);
    expect(registry.entries('root')()).toEqual([a, c]);
    expect(registry.entries('edge-labels')()).toEqual([b]);
    expect(registry.entries('viewport-back')()).toEqual([]);
    expect(registry.entries('root')).toBe(registry.entries('root'));
  });

  it('removes one entry, once', () => {
    const registry = createFlowInjector().get(PortalRegistry);
    const [a, b] = [entry('a'), entry('b')];
    const removeA = registry.add('root', a);
    registry.add('root', b);
    removeA();
    const left = registry.entries('root')();
    expect(left).toEqual([b]);
    removeA();
    expect(registry.entries('root')()).toBe(left);
    registry.add('root', a);
    expect(registry.entries('root')()).toEqual([b, a]);
  });

  it('tells only the readers of the layer that changed', () => {
    const registry = createFlowInjector().get(PortalRegistry);
    let reads = 0;
    const labels = computed(() => {
      reads++;
      return registry.entries('edge-labels')().length;
    });
    expect(labels()).toBe(0);
    registry.add('root', entry('a'));
    expect(labels()).toBe(0);
    expect(reads).toBe(1);
    registry.add('edge-labels', entry('b'));
    expect(labels()).toBe(1);
  });
});
