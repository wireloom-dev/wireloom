import { CSP_NONCE, Component, Directive, input } from '@angular/core';
import { Background } from '@wireloom/core/background';
import { applyNodeChanges, withDefaults, type Edge, type Node } from '@wireloom/core';
import { defineWireloomElement } from './define-element';
import { create, define, flowOf, labels, row, show, turn } from './elements-page.test-d';

afterEach(async () => {
  document.body.replaceChildren();
  await turn();
});

describe('properties', () => {
  it('render what they are given, before and after the element is in the page', async () => {
    const element = create(define().name);
    element.nodes = row();
    const flow = await show(element);
    expect(labels(element)).toEqual(['a', 'b', 'c']);
    element.nodes = [{ id: 'z', position: { x: 0, y: 0 }, data: { label: 'z' } }];
    element.edges = [{ id: 'loop', source: 'z', target: 'z' }];
    await flow.settle();
    expect(labels(element)).toEqual(['z']);
    expect(flow.edgeIds()).toEqual(['loop']);
  });

  it('work when they are set before the element is defined, and when it is in the page already', async () => {
    const element = document.createElement('late-flow') as HTMLElement & { nodes: Node[]; minZoom: number };
    element.nodes = row();
    element.minZoom = 0.1;
    document.body.append(element);
    defineWireloomElement('late-flow');
    const flow = await flowOf(element);
    expect(labels(element)).toEqual(['a', 'b', 'c']);
    expect(Object.hasOwn(element, 'nodes')).toBe(false);
    expect(flow.runtime.options.get('minZoom')()).toBe(0.1);
  });

  it('show a text of a user as text', async () => {
    const element = create(define().name);
    element.nodes = [{ id: 'a', position: { x: 0, y: 0 }, data: { label: '<img src=x>' } }];
    await show(element);
    expect(labels(element)).toEqual(['<img src=x>']);
    expect(element.querySelector('img')).toBeNull();
  });

  it('set options, and undefined brings the default back', async () => {
    const element = create(define({ features: [withDefaults({ maxZoom: 7 })] }).name);
    element.maxZoom = 3;
    const flow = await show(element);
    const maxZoom = flow.runtime.options.get('maxZoom');
    expect(maxZoom()).toBe(3);
    element.maxZoom = undefined;
    await flow.settle();
    expect(maxZoom()).toBe(7);
  });

  it('have attributes where the value is a text, a number or a switch', async () => {
    const { name } = define();
    document.body.innerHTML = `<${name} min-zoom="0.2" nodes-draggable="false" snap-to-grid nodes="x"></${name}>`;
    const element = document.body.firstElementChild as HTMLElement;
    const { runtime, settle } = await flowOf(element).then((flow) => ({
      runtime: flow.runtime,
      settle: () => flow.settle(),
    }));
    expect(runtime.options.get('minZoom')()).toBe(0.2);
    expect(runtime.options.get('nodesDraggable')()).toBe(false);
    expect(runtime.options.get('snapToGrid')()).toBe(true);
    expect(labels(element)).toEqual([]);
    element.removeAttribute('nodes-draggable');
    await settle();
    expect(runtime.options.get('nodesDraggable')()).toBe(true);
  });
});

describe('events', () => {
  it('tell of an edit, and the property has the new array', async () => {
    const element = create(define().name);
    const before = (element.nodes = row());
    const flow = await show(element);
    const heard: Node[][] = [];
    element.addEventListener('nodesChange', ({ detail }) => {
      expect(element.nodes).toBe(detail);
      heard.push(detail);
    });
    await flow.node('a').drag({ x: 40, y: 20 });
    expect(heard.at(-1)?.[0]?.position).toEqual({ x: 40, y: 20 });
    // The node nobody has touched is the same object, for a host that compares.
    expect(before[1]?.position).toBe(heard.at(-1)?.[1]?.position);
  });

  it('do not go round when the host answers each one with the array, or with an equal one', async () => {
    for (const answer of [(nodes: Node[]) => nodes, (nodes: Node[]) => nodes.map((node) => ({ ...node }))]) {
      const element = create(define().name);
      element.nodes = row();
      let count = 0;
      element.addEventListener('nodesChange', ({ detail }) => {
        count += 1;
        element.nodes = answer(detail);
      });
      const flow = await show(element);
      const start = count;
      await flow.node('a').drag({ x: 40, y: 0 });
      await turn();
      await flow.settle();
      expect(count - start).toBeLessThan(6);
      expect(element.nodes[0]?.position).toEqual({ x: 40, y: 0 });
    }
  });

  it('only ask when the flow is controlled', async () => {
    const element = create(define().name);
    const nodes = (element.nodes = row());
    element.controlled = true;
    const flow = await show(element);
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(element.nodes).toBe(nodes);
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
    element.addEventListener('nodeChanges', ({ detail }) => {
      element.nodes = applyNodeChanges(element.nodes ?? [], detail);
    });
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(flow.node('a').position()).toEqual({ x: 40, y: 0 });
  });

  it('take back an edit when the host sets the old array again', async () => {
    const element = create(define().name);
    const nodes = (element.nodes = row());
    const flow = await show(element);
    await flow.node('a').drag({ x: 40, y: 0 });
    element.nodes = nodes;
    await flow.settle();
    expect(flow.node('a').position()).toEqual({ x: 0, y: 0 });
  });

  it('come for edges, for a click and for the viewport', async () => {
    const element = create(define().name);
    element.nodes = row();
    element.viewport = { x: 0, y: 0, zoom: 1 };
    const flow = await show(element);
    const edges: Edge[][] = [];
    const clicked: string[] = [];
    element.addEventListener('edgesChange', ({ detail }) => edges.push(detail));
    element.addEventListener('nodeClick', ({ detail }) => clicked.push(detail.node.id));
    await flow.connect({ source: 'a', target: 'b' });
    await flow.node('c').click();
    expect(edges.at(-1)).toMatchObject([{ source: 'a', target: 'b' }]);
    expect(element.edges).toBe(edges.at(-1));
    expect(clicked).toEqual(['c']);
    await element.instance?.setViewport({ x: 5, y: 6, zoom: 1 });
    await flow.settle();
    expect(element.viewport).toEqual({ x: 5, y: 6, zoom: 1 });
  });
});

describe('the element in the page', () => {
  it('keeps its flow when it is moved', async () => {
    const { name, applications } = define();
    const element = create(name);
    element.nodes = row();
    await show(element);
    const { instance } = element;
    const other = document.body.appendChild(document.createElement('section'));
    other.append(element);
    (element as unknown as { connectedMoveCallback(): void }).connectedMoveCallback();
    await turn();
    expect(element.instance).toBe(instance);
    expect(labels(element)).toEqual(['a', 'b', 'c']);
    expect(applications).toEqual({ started: 1, ended: 0 });
  });

  it('comes back with its nodes and its viewport after it was taken out', async () => {
    const element = create(define().name);
    element.nodes = row();
    element.fitView = true;
    const flow = await show(element);
    await flow.node('a').drag({ x: 40, y: 0 });
    await element.instance?.setViewport({ x: 11, y: 12, zoom: 1.5 });
    element.remove();
    await turn();
    expect(element.instance).toBeUndefined();
    expect(element.childNodes).toHaveLength(0);
    // What is set meanwhile counts.
    element.nodes = element.nodes.slice(0, 2);
    const again = await show(element);
    expect(labels(element)).toEqual(['a', 'b']);
    expect(again.node('a').position()).toEqual({ x: 40, y: 0 });
    expect(element.instance?.getViewport()).toEqual({ x: 11, y: 12, zoom: 1.5 });
  });

  it('shares an application with the others of its name, and the last one ends it', async () => {
    const { name, applications } = define();
    const [one, two] = [create(name), create(name)];
    one.nodes = row();
    two.nodes = row().slice(0, 1);
    await show(one);
    await show(two);
    expect(applications).toEqual({ started: 1, ended: 0 });
    expect(one.instance?.id()).not.toBe(two.instance?.id());
    expect([labels(one), labels(two)]).toEqual([['a', 'b', 'c'], ['a']]);
    one.remove();
    await turn();
    expect(applications.ended).toBe(0);
    two.nodes = row().slice(0, 2);
    await (await flowOf(two)).settle();
    expect(labels(two)).toEqual(['a', 'b']);
    two.remove();
    await turn();
    expect(applications).toEqual({ started: 1, ended: 1 });
    await show(one);
    expect(applications).toEqual({ started: 2, ended: 1 });
  });

  it('leaves no listener behind', async () => {
    const open = new Map<string, number>();
    const targets: EventTarget[] = [window, document, document.documentElement, document.body];
    for (const [index, target] of targets.entries()) {
      for (const [method, step] of [['addEventListener', 1] as const, ['removeEventListener', -1] as const]) {
        const original = target[method].bind(target);
        vi.spyOn(target, method).mockImplementation((...args: Parameters<EventTarget['addEventListener']>) => {
          const [type, , options] = args;
          const capture = typeof options === 'object' ? options.capture : options;
          const key = `${String(index)} ${type} ${String(!!capture)}`;
          open.set(key, (open.get(key) ?? 0) + step);
          original(...args);
        });
      }
    }
    const element = create(define().name);
    element.nodes = row();
    const flow = await show(element);
    await flow.node('a').drag({ x: 40, y: 0 });
    expect(open.size).toBeGreaterThan(0);
    element.remove();
    await turn();
    vi.restoreAllMocks();
    expect([...open].filter(([, count]) => count > 0)).toEqual([]);
  });

  it('starts nothing when it is gone before the application is there', async () => {
    const { name, applications } = define();
    const element = create(name);
    document.body.append(element);
    element.remove();
    await turn();
    expect(element.childNodes).toHaveLength(0);
    expect(applications.started).toBe(applications.ended);
    // Out and in again, slower than a move and faster than the start.
    document.body.append(element);
    element.remove();
    await Promise.resolve();
    await show(element);
    expect(element.querySelectorAll('wire-loom')).toHaveLength(1);
  });

  it('keeps what the host puts beside the flow, and its class', async () => {
    const element = create(define().name);
    element.append('beside');
    element.className = 'mine';
    await show(element);
    element.className = 'other';
    expect(element.querySelector('wire-loom')?.classList.contains('angular-flow')).toBe(true);
    element.remove();
    await turn();
    expect(element.outerHTML).toContain('class="other">beside<');
  });
});

describe('defineWireloomElement', () => {
  it('leaves a name alone that is taken', () => {
    const { name } = define();
    const first = customElements.get(name);
    expect(() => {
      defineWireloomElement(name);
    }).not.toThrow();
    expect(customElements.get(name)).toBe(first);
  });

  it('has a name of its own', () => {
    defineWireloomElement();
    expect(customElements.get('wire-loom-element')).toBeDefined();
  });

  it('does nothing where there are no custom elements, as on a server', () => {
    vi.stubGlobal('customElements', undefined);
    expect(() => {
      defineWireloomElement('server-flow');
    }).not.toThrow();
    vi.unstubAllGlobals();
    expect(customElements.get('server-flow')).toBeUndefined();
  });

  it('takes providers, such as the nonce for the styles of a component', async () => {
    @Component({ selector: 'app-styled', template: 'styled', styles: ':host { color: rgb(1, 2, 3) }' })
    class Styled {}
    const { name } = define({ parts: [Styled], providers: [{ provide: CSP_NONCE, useValue: 'abc' }] });
    await show(create(name));
    const style = [...document.querySelectorAll('style')].find(({ textContent }) => textContent.includes('1, 2, 3'));
    expect(style?.getAttribute('nonce')).toBe('abc');
  });

  it('gives each element parts with their inputs, plugins and features', async () => {
    @Directive({ host: { 'data-plugin': 'on' } })
    class Plugin {}
    @Component({ selector: 'app-note', template: '{{ text() }}' })
    class Note {
      readonly text = input.required<string>();
    }
    const { name } = define({
      parts: [Background, [Note, { text: 'a part' }]],
      plugins: [Plugin],
      features: [withDefaults({ snapToGrid: true })],
    });
    const element = create(name);
    const flow = await show(element);
    const root = element.querySelector('wire-loom');
    expect(root?.getAttribute('data-plugin')).toBe('on');
    expect(root?.querySelector(':scope > wl-background pattern')).not.toBeNull();
    expect(root?.querySelector(':scope > app-note')?.textContent).toBe('a part');
    expect(flow.runtime.options.get('snapToGrid')()).toBe(true);
    element.remove();
    await turn();
    expect(element.childNodes).toHaveLength(0);
  });
});
