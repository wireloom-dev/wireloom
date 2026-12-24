import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom, withDefaults } from '../../config';
import { FlowOptions } from '../../contracts';
import { createFlowInjector, expectNotImplemented } from '../../testing-internal';

describe('DefaultFlowOptions', () => {
  it('prefers inputs, then the nearest defaults, then the table', () => {
    TestBed.configureTestingModule({
      providers: [provideWireloom(withDefaults({ minZoom: 0.1, maxZoom: 9 }), withDefaults({ maxZoom: 5 }))],
    });
    const options = createFlowInjector().get(FlowOptions);
    const maxZoom = options.get('maxZoom');
    expect([options.get('minZoom')(), maxZoom(), options.get('snapToGrid')()]).toEqual([0.1, 5, false]);
    const input = signal<number | undefined>(undefined);
    const end = options.connect({ maxZoom: input });
    expect(maxZoom()).toBe(5);
    input.set(3);
    expect(maxZoom()).toBe(3);
    end();
    expect(maxZoom()).toBe(5);
    expect(options.get('maxZoom')).toBe(maxZoom);
  });

  it('gives each flow an id of its own and tells whether the user may do anything', () => {
    const [first, second] = [createFlowInjector().get(FlowOptions), createFlowInjector().get(FlowOptions)];
    expect(first.get('id')()).not.toBe(second.get('id')());
    expect(first.interactive()).toBe(true);
    first.connect({
      nodesDraggable: signal(false),
      nodesConnectable: signal(false),
      elementsSelectable: signal(false),
    });
    expect(first.interactive()).toBe(false);
    expectNotImplemented('WP-100', [
      () => {
        first.setInteractivity({ nodesDraggable: true });
      },
    ]);
  });
});
