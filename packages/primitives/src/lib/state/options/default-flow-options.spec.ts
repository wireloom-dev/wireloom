import { EnvironmentInjector, Injector, createEnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideWireloom, withDefaults } from '../../config';
import { FlowOptions } from '../../contracts';
import { FlowScope } from '../../scope/flow-scope';
import { createFlowInjector } from '../../testing-internal';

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
  });

  it('locks and unlocks the flow until an input changes', () => {
    const options = createFlowInjector().get(FlowOptions);
    const nodesDraggable = signal<boolean | undefined>(undefined);
    const end = options.connect({ nodesDraggable });
    const draggable = options.get('nodesDraggable');
    options.setInteractivity({ nodesDraggable: false, nodesConnectable: false, elementsSelectable: false });
    expect([draggable(), options.interactive()]).toEqual([false, false]);
    options.setInteractivity({ elementsSelectable: true });
    expect([draggable(), options.interactive()]).toEqual([false, true]);
    nodesDraggable.set(true);
    expect(draggable()).toBe(true);
    options.setInteractivity({ nodesDraggable: false });
    end();
    expect(draggable()).toBe(true);
    expect(options.get('nodesDraggable')).toBe(draggable);
  });

  it('merges the defaults of application, route and component key by key', () => {
    TestBed.configureTestingModule({
      providers: [provideWireloom(withDefaults({ minZoom: 0.1, maxZoom: 9, snapToGrid: true }))],
    });
    const route = createEnvironmentInjector(
      [provideWireloom(withDefaults({ maxZoom: 5, panOnScroll: true }))],
      TestBed.inject(EnvironmentInjector),
    );
    const component = createEnvironmentInjector(
      [provideWireloom(withDefaults({ panOnScroll: false, deleteKeyCode: null }))],
      route,
    );
    const scope = new FlowScope(component.get(Injector));
    const options = scope.injector.get(FlowOptions);
    const names = ['minZoom', 'maxZoom', 'snapToGrid', 'panOnScroll', 'deleteKeyCode', 'connectionRadius'] as const;
    expect(names.map((name) => options.get(name)())).toEqual([0.1, 5, true, false, null, 20]);
    options.connect({ deleteKeyCode: signal('Delete'), snapToGrid: signal(false) });
    expect(names.map((name) => options.get(name)())).toEqual([0.1, 5, false, false, 'Delete', 20]);
    scope.destroy();
  });
});
