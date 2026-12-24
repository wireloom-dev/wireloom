import { signal } from '@angular/core';
import { ElementRegistry, FlowOptions } from '../contracts';
import { createFlowInjector } from '../testing-internal';
import { isTyping } from '../utils/is-typing';
import { DefaultElementRegistry, hasVisibleFocus } from './element-registry';

/** The path of an event on the innermost first child. */
function pathOf(root: Element): Element[] {
  const path = [root];
  for (let step = root.firstElementChild; step; step = step.firstElementChild) path.unshift(step);
  return path;
}

function setup(html: string) {
  const injector = createFlowInjector();
  const root = document.createElement('div');
  root.innerHTML = html;
  const registry = injector.get(DefaultElementRegistry);
  expect(injector.get(ElementRegistry)).toBe(registry);
  const path = pathOf(root);
  const element = (depth: number): Element => {
    const found = path.at(-1 - depth);
    if (!found) throw new Error(`Nothing is ${depth.toString()} levels deep.`);
    return found;
  };
  return { injector, registry, root, path, element, resolve: () => registry.resolve(path, root) };
}

describe('the element registry', () => {
  it('finds the nearest part and the node around it', () => {
    const { registry, element, resolve } = setup('<div><p><b><i></i></b></p></div>');
    expect(resolve()).toMatchObject({ part: { kind: 'root' }, owner: null });
    registry.register(element(1), { kind: 'node', id: 'a' });
    expect(resolve()).toMatchObject({ part: { kind: 'node', id: 'a' }, owner: { kind: 'node', id: 'a' }, nodeId: 'a' });
    const handle = { kind: 'handle', nodeId: 'a', handleId: 'h', type: 'source' } as const;
    const remove = registry.register(element(3), handle);
    expect(resolve()).toMatchObject({
      part: handle,
      owner: { kind: 'node', id: 'a' },
      handle: { nodeId: 'a', handleId: 'h', type: 'source' },
      noDrag: true,
      noPan: true,
    });
    remove();
    expect(resolve().part.kind).toBe('node');
    expect(resolve().handle).toBeUndefined();
  });

  it.each([
    [{ kind: 'edge', id: 'e' }, { kind: 'edge', id: 'e' }, ['nopan']],
    [{ kind: 'reconnect-anchor', edgeId: 'e', type: 'source' }, { kind: 'edge', id: 'e' }, ['nodrag', 'nopan']],
    [{ kind: 'resize-control', nodeId: 'a', position: 'top' }, { kind: 'node', id: 'a' }, ['nodrag', 'nopan']],
    [{ kind: 'drag-handle', id: 'a' }, { kind: 'node', id: 'a' }, []],
    [{ kind: 'nodes-selection' }, null, ['nopan']],
    [{ kind: 'pane' }, null, []],
    [{ kind: 'panel' }, null, []],
    [{ kind: 'minimap' }, null, []],
    [{ kind: 'custom', name: 'note', id: '1' }, null, []],
  ] as const)('knows %o', (part, owner, boundaries) => {
    const { registry, element, resolve } = setup('<div></div>');
    registry.register(element(1), part);
    const target = resolve();
    expect(target.part).toEqual(part);
    expect(target.owner).toEqual(owner);
    expect([...target.boundaries]).toEqual(boundaries);
    expect(target.edgeId).toBe(owner?.kind === 'edge' ? 'e' : undefined);
  });

  it('reads a part when it is asked, so an id can change', () => {
    const { registry, element, resolve } = setup('<div></div>');
    const id = signal('a');
    registry.register(element(1), () => ({ kind: 'node', id: id() }));
    expect(registry.elementOf('node', 'a')).toBe(element(1));
    id.set('b');
    expect(resolve().nodeId).toBe('b');
    expect(registry.elementOf('node', 'a')).toBeNull();
    expect(registry.elementOf('node', 'b')).toBe(element(1));
    expect(registry.elementOf('edge', 'b')).toBeNull();
  });

  it('forgets an element with its registration, and only then', () => {
    const { registry, element, resolve } = setup('<div></div>');
    const removed: string[] = [];
    const stop = registry.onRemoved((_element, part) => removed.push(part().kind));
    const first = registry.register(element(1), { kind: 'node', id: 'a' });
    const second = registry.register(element(1), { kind: 'node', id: 'b' });
    first();
    expect(resolve().nodeId).toBe('b');
    expect(registry.elementOf('node', 'b')).toBe(element(1));
    second();
    expect(registry.elementOf('node', 'b')).toBeNull();
    expect(resolve().part.kind).toBe('root');
    stop();
    registry.register(element(1), { kind: 'pane' })();
    expect(removed).toEqual(['node']);
  });

  it('knows whether the flow has a pane', () => {
    const { registry, element } = setup('<div></div>');
    expect(registry.hasPane()).toBe(false);
    const remove = registry.register(element(1), { kind: 'pane' });
    expect(registry.hasPane()).toBe(true);
    remove();
    expect(registry.hasPane()).toBe(false);
  });

  it('finds boundaries by directive and by class, wherever they are up to the flow', () => {
    const { registry, element, resolve } = setup('<div class="nowheel"><p class="nodrag nopan"><b></b></p></div>');
    expect([...resolve().boundaries]).toEqual(['nodrag', 'nopan', 'nowheel']);
    const enabled = signal(false);
    const conditional = registry.registerBoundary(element(3), 'nokey', enabled);
    const always = registry.registerBoundary(element(3), 'nokey');
    expect(resolve().noKey).toBe(true);
    always();
    expect(resolve().noKey).toBe(false);
    enabled.set(true);
    expect(resolve().noKey).toBe(true);
    conditional();
    expect(resolve().noKey).toBe(false);
  });

  it('takes the class names of the options instead', () => {
    const { injector, resolve } = setup(
      '<div class="nodrag"><p class="still quiet"><b class="fixed calm"></b></p></div>',
    );
    injector.get(FlowOptions).connect({
      noDragClass: signal('still'),
      noPanClass: signal('fixed'),
      noWheelClass: signal('calm'),
      noKeyClass: signal('quiet'),
    });
    expect([...resolve().boundaries]).toEqual(['nopan', 'nowheel', 'nodrag', 'nokey']);
  });

  it('never looks beyond the flow', () => {
    const outside = document.createElement('div');
    outside.className = 'nodrag nowheel';
    const { registry, root, path } = setup('<div></div>');
    outside.append(root);
    registry.register(outside, { kind: 'panel' });
    const target = registry.resolve([...path, outside, document, window], root);
    expect(target.part.kind).toBe('root');
    expect(target.boundaries.size).toBe(0);
  });

  it.each([
    ['<input>', true],
    ['<textarea></textarea>', true],
    ['<select></select>', true],
    ['<div contenteditable><b></b></div>', true],
    ['<div contenteditable="false"></div>', false],
    ['<button></button>', false],
  ])('knows whether %s takes text', (html, editable) => {
    expect(setup(html).resolve().editable).toBe(editable);
  });

  it('matches a selector inside the node only, for the option dragHandle', () => {
    const { registry, element, resolve } = setup(
      '<div class="canvas"><p class="card"><b class="grip"><i></i></b></p></div>',
    );
    registry.register(element(2), { kind: 'node', id: 'a' });
    expect(['.grip', '.card', '.canvas'].map((selector) => resolve().matches(selector))).toEqual([true, true, false]);
    expect(resolve().inDragHandle).toBe(false);
    registry.register(element(3), { kind: 'drag-handle', id: 'a' });
    expect(resolve().inDragHandle).toBe(true);
  });

  it('does not take the drag handle of the node around a node', () => {
    const { registry, element, resolve } = setup('<div><p><b></b></p></div>');
    registry.register(element(1), { kind: 'drag-handle', id: 'outer' });
    registry.register(element(2), { kind: 'node', id: 'inner' });
    expect(resolve()).toMatchObject({ inDragHandle: false, owner: { id: 'inner' } });
  });
});

describe('typing', () => {
  it('follows upstream: the focused element or an area that keeps its keys', () => {
    const { path } = setup('<div class="nokey"><button></button></div>');
    expect(isTyping(path, 'nokey')).toBe(true);
    expect(isTyping(path, 'other')).toBe(false);
    expect(isTyping(setup('<input>').path, 'nokey')).toBe(true);
    // A button inside an editable element is not one itself.
    expect(isTyping(setup('<div contenteditable><button></button></div>').path, 'nokey')).toBe(false);
    expect(isTyping([window], 'nokey')).toBe(false);
  });

  it('keeps the keys of an area from every flow of the page, for as long as the area says so', () => {
    // The area belongs to the first flow. The second one hears its keys too and knows nothing of it.
    const { registry, path, element } = setup('<div><button></button></div>');
    setup('<div></div>');
    const enabled = signal(true);
    const conditional = registry.registerBoundary(element(1), 'nokey', enabled);
    const other = registry.registerBoundary(element(1), 'nopan');
    expect(isTyping(path, 'nokey')).toBe(true);
    enabled.set(false);
    expect(isTyping(path, 'nokey')).toBe(false);
    const always = registry.registerBoundary(element(1), 'nokey');
    conditional();
    expect(isTyping(path, 'nokey')).toBe(true);
    always();
    expect(isTyping(path, 'nokey')).toBe(false);
    other();
  });

  it('shows no focus for an element without it', () => {
    expect(hasVisibleFocus(document.createElement('p'))).toBe(false);
  });
});
