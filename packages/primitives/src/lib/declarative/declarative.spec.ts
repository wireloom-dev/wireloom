// A flow written as a template: what the application writes is the flow, and what the flow does is in the
// signals of the application.
import { Component, Directive, signal, viewChild, type Type } from '@angular/core';
import type { Edge, Node } from '@wireloom/kernel';
import { provideWireloom, withChangeInterceptors, withGuards } from '../config';
import { WlEdge, WlEdgeLayer } from '../edge';
import { WlFlow } from '../flow';
import { WlHandle } from '../handle';
import { WlNode, WlNodeView, injectNodeContext, injectNodeId } from '../node';
import { ShownNodes } from '../node/shown-nodes.test-d';
import { FlowProvider } from '../scope/flow-provider';
import { render, renderOnServer, targetOf, testNode } from '../testing-internal';
import { WlViewport } from '../viewport';
import { Board, Probe, onNode, open, renders, task } from './template-page.test-d';

/** Nodes of an array beside one of a template. */
@Component({
  imports: [Probe, ShownNodes, WlFlow, WlNode],
  template: `<div wlFlow [(appNodes)]="nodes" (flowError)="errors.push($event.code)">
    <app-probe />
    <i wlNode id="declared" [(position)]="at" [width]="50" [height]="20"></i>
  </div>`,
})
class Mixed {
  readonly nodes = signal<readonly Node[]>([
    { ...testNode('group', 200, 0), width: 300, height: 200 },
    { ...testNode('own', 300, 80), width: 50, height: 20 },
  ]);
  readonly at = signal({ x: 250, y: 50 });
  readonly errors: string[] = [];
  readonly probe = viewChild.required(Probe);
}
async function openMixed() {
  const page = await render(Mixed);
  const { nodes } = page.component.probe();
  return { ...page, nodes, place: (id: string) => nodes.geometry(id)?.positionAbsolute };
}

const transform = (element: Element | undefined): string | undefined =>
  (element as HTMLElement | undefined)?.style.transform;

describe('a flow written as a template (US-190-01)', () => {
  it('has the nodes at their positions, the edges between them, and no array', async () => {
    const { nodes, edges, cards, paths, component } = await open();
    expect(nodes.ids()).toEqual(['a', 'b', 'c']);
    expect([nodes.arrayConnected(), edges.arrayConnected()]).toEqual([false, false]);
    // As jsdom writes them.
    expect(cards().map(transform)).toEqual(['translate(0px)', 'translate(200px, 100px)', 'translate(400px)']);
    // From the middle of the right side of a to the middle of the left side of b.
    expect(paths()).toEqual([expect.stringMatching(/^M100,20 C.* 200,120$/)]);
    expect(edges.connections({ nodeId: 'b', type: 'target' })).toHaveLength(1);
    expect(component.errors).toEqual([]);
  });

  it('leaves the parent to the template, and does not move the node instead', async () => {
    const { nodes, component, fixture, place } = await openMixed();
    expect(['declared', 'own', 'gone'].map((id) => nodes.isDeclared(id))).toEqual([true, false, false]);
    nodes.changeParent('declared', 'group');
    nodes.changeParent('own', 'group');
    await fixture.whenStable();
    expect([place('declared'), nodes.node('declared')?.parentId]).toEqual([{ x: 250, y: 50 }, undefined]);
    expect([place('own'), nodes.node('own')?.parentId]).toEqual([{ x: 300, y: 80 }, 'group']);
    expect(component.at()).toEqual({ x: 250, y: 50 });
    expect(component.errors).toEqual(['template-node']);
  });

  it('forgets what goes with its directive', async () => {
    const { nodes, edges, component, fixture } = await open();
    component.links.set([]);
    component.tasks.update(([a, , c]) => [a, c].flatMap((left) => left ?? []));
    await fixture.whenStable();
    expect([nodes.ids(), edges.ids()]).toEqual([['a', 'c'], []]);
    expect([nodes.node('b'), nodes.geometry('b'), nodes.internalNode('b'), nodes.measured('b')]).toEqual(
      Array(4).fill(undefined),
    );
    expect([edges.edge('ab'), edges.endpoints('ab'), edges.connections({ nodeId: 'a' })]).toEqual([
      undefined,
      undefined,
      [],
    ]);
    expect([nodes.list().length, nodes.lookup().size, edges.list().length]).toEqual([2, 2, 0]);
  });

  it('follows an id that changes, also when two nodes swap theirs', async () => {
    @Component({
      imports: [Probe, WlFlow, WlNode],
      template: `<div wlFlow (flowError)="errors.push($event.code)">
        <app-probe />
        <i wlNode [id]="first()" [position]="{ x: 1, y: 0 }"></i>
        <i wlNode [id]="second()" [position]="{ x: 2, y: 0 }"></i>
      </div>`,
    })
    class Swap {
      readonly first = signal('a');
      readonly second = signal('b');
      readonly errors: string[] = [];
      readonly probe = viewChild.required(Probe);
    }
    const { component, fixture } = await render(Swap);
    const { nodes } = component.probe();
    const x = (id: string) => nodes.node(id)?.position.x;
    component.first.set('b');
    component.second.set('a');
    await fixture.whenStable();
    expect([x('a'), x('b')]).toEqual([2, 1]);
    component.first.set('new');
    await fixture.whenStable();
    expect([[...nodes.ids()].sort(), x('new')]).toEqual([['a', 'new'], 1]);
    expect(component.errors).toEqual([]);
  });
});

describe('the inputs of the directives', () => {
  const node = {
    id: 'n',
    position: { x: 1, y: 2 },
    selected: true,
    type: 'task',
    data: { title: 'T' },
    parentId: 'p',
    width: 11,
    height: 12,
    initialWidth: 13,
    initialHeight: 14,
    hidden: false,
    draggable: false,
    selectable: false,
    connectable: false,
    deletable: false,
    focusable: false,
    dragHandle: '.grip',
    extent: 'parent',
    expandParent: true,
    origin: [0.5, 0.5],
    zIndex: 3,
    sourcePosition: 'right',
    targetPosition: 'left',
    handles: [{ type: 'source', position: 'right', x: 1, y: 1 }],
    ariaLabel: 'label',
    ariaRole: 'button',
  } satisfies Node;
  const edge = {
    id: 'e',
    source: 'n',
    target: 'p',
    selected: true,
    type: 'step',
    data: { weight: 1 },
    sourceHandle: 's',
    targetHandle: 't',
    hidden: false,
    animated: true,
    selectable: false,
    deletable: false,
    focusable: false,
    reconnectable: 'source',
    zIndex: 3,
    interactionWidth: 5,
    markerStart: 'start',
    markerEnd: 'end',
    pathOptions: { offset: 4 },
    ariaLabel: 'label',
    ariaRole: 'button',
  } satisfies Edge;

  it('are the fields of the node and the edge, all of them', async () => {
    @Component({
      imports: [Probe, WlEdge, WlEdgeLayer, WlFlow, WlNode],
      template: `<div wlFlow>
        <app-probe />
        <svg wlEdgeLayer>
          <g
            wlEdge
            [id]="edge.id"
            [source]="edge.source"
            [target]="edge.target"
            [selected]="edge.selected"
            [type]="edge.type"
            [data]="edge.data"
            [sourceHandle]="edge.sourceHandle"
            [targetHandle]="edge.targetHandle"
            [hidden]="edge.hidden"
            [animated]="edge.animated"
            [selectable]="edge.selectable"
            [deletable]="edge.deletable"
            [focusable]="edge.focusable"
            [reconnectable]="edge.reconnectable"
            [zIndex]="edge.zIndex"
            [interactionWidth]="edge.interactionWidth"
            [markerStart]="edge.markerStart"
            [markerEnd]="edge.markerEnd"
            [pathOptions]="edge.pathOptions"
            [ariaLabel]="edge.ariaLabel"
            [ariaRole]="edge.ariaRole"
          ></g>
        </svg>
        <i
          wlNode
          [id]="node.id"
          [position]="node.position"
          [selected]="node.selected"
          [type]="node.type"
          [data]="node.data"
          [parentId]="node.parentId"
          [width]="node.width"
          [height]="node.height"
          [initialWidth]="node.initialWidth"
          [initialHeight]="node.initialHeight"
          [hidden]="node.hidden"
          [draggable]="node.draggable"
          [selectable]="node.selectable"
          [connectable]="node.connectable"
          [deletable]="node.deletable"
          [focusable]="node.focusable"
          [dragHandle]="node.dragHandle"
          [extent]="node.extent"
          [expandParent]="node.expandParent"
          [origin]="node.origin"
          [zIndex]="node.zIndex"
          [sourcePosition]="node.sourcePosition"
          [targetPosition]="node.targetPosition"
          [handles]="node.handles"
          [ariaLabel]="node.ariaLabel"
          [ariaRole]="node.ariaRole"
        ></i>
        <i wlNode id="p"></i>
      </div>`,
    })
    class Everything {
      protected readonly node: Required<Pick<Node, keyof typeof node>> = node;
      protected readonly edge: Required<Pick<Edge, keyof typeof edge>> = edge;
      readonly probe = viewChild.required(Probe);
    }
    const { nodes, edges } = (await render(Everything)).component.probe();
    expect(nodes.node('n')).toEqual(node);
    expect(edges.edge('e')).toEqual(edge);
    // Nothing the application did not write is in the node.
    expect(nodes.node('p')).toEqual({ id: 'p', position: { x: 0, y: 0 }, selected: false, data: {} });
    const inputs = (type: Type<unknown>): string[] =>
      Object.keys((type as unknown as { ɵdir: { inputs: object } }).ɵdir.inputs).sort();
    expect(inputs(WlNode)).toEqual(Object.keys(node).sort());
    expect(inputs(WlEdge)).toEqual(Object.keys(edge).sort());
  });

  it('may leave the ends of an edge open', async () => {
    @Component({
      imports: [Probe, WlEdge, WlFlow],
      template: `<div wlFlow>
        <app-probe /><svg>
          <g wlEdge id="e" #edge="wlEdge"><path [attr.d]="edge.path()" /></g>
        </svg>
      </div>`,
    })
    class Loose {
      readonly probe = viewChild.required(Probe);
    }
    const { component, element } = await render(Loose);
    expect(component.probe().edges.edge('e')).toMatchObject({ source: '', target: '' });
    expect(element('path').getAttribute('d')).toBe('');
  });
});

describe('changes come back through the models (US-190-02, US-190-10)', () => {
  it('a drag writes one signal of the application per move, at once, and runs one node and its edges', async () => {
    const { nodes, driver, task, component, fixture } = await open();
    const moved = task('a').position;
    const set = vi.spyOn(moved, 'set');
    const others = ['b', 'c'].map((id) => vi.spyOn(task(id).position, 'set'));
    const { tasks } = component;
    const before = tasks();
    driver.down({ x: 50, y: 20 }, onNode('a'));
    driver.move({ x: 60, y: 20 });
    await fixture.whenStable();
    set.mockClear();
    renders.take();
    for (let step = 1; step <= 5; step++) {
      driver.move({ x: 60 + step, y: 20 });
      // In the same task.
      expect(moved().x).toBe(step);
      expect(nodes.node('a')?.position).toBe(moved());
      await fixture.whenStable();
      expect(renders.take()).toEqual({ a: 1, ab: 1 });
    }
    expect(set).toHaveBeenCalledTimes(5);
    for (const other of others) expect(other).not.toHaveBeenCalled();
    expect(tasks()).toBe(before);
    expect(nodes.node('a')?.dragging).toBe(true);
    driver.up();
    expect(nodes.node('a')?.dragging).toBe(false);
  });

  it('selecting and deselecting write selected, of an edge too', async () => {
    const { driver, task, nodes, fixture, cards } = await open();
    driver.drag({ x: 50, y: 20 }, { x: 80, y: 20 }, onNode('a'));
    expect(task('a').selected()).toBe(true);
    driver.drag({ x: 250, y: 120 }, { x: 280, y: 120 }, onNode('b'));
    expect([task('a').selected(), task('b').selected()]).toEqual([false, true]);
    expect(nodes.selectedIds()).toEqual(['b']);
    await fixture.whenStable();
    expect(cards().map((card) => card.classList.contains('selected'))).toEqual([false, true, false]);
  });

  it('what a handler drops never reaches the model', async () => {
    const { driver, task, component, nodes } = await open();
    component.handle = (changes) => {
      for (const change of changes.getByType('position')) changes.remove(change);
    };
    driver.drag({ x: 50, y: 20 }, { x: 90, y: 20 }, onNode('a'));
    expect([task('a').position(), nodes.node('a')?.position]).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ]);
  });

  it('nor does what an interceptor drops', async () => {
    const still = withChangeInterceptors((changes, next) => {
      next({ ...changes, nodeChanges: changes.nodeChanges.filter(({ type }) => type !== 'position') });
    });
    const { driver, task } = await open(provideWireloom(still));
    driver.drag({ x: 50, y: 20 }, { x: 90, y: 20 }, onNode('a'));
    expect([task('a').position().x, task('a').selected()]).toEqual([0, true]);
  });

  it('a rollback gives the application back what it had', async () => {
    const { driver, task, nodes } = await open();
    driver.down({ x: 50, y: 20 }, onNode('a'));
    driver.move({ x: 60, y: 20 });
    driver.move({ x: 90, y: 20 });
    expect(task('a').position().x).toBe(30);
    driver.cancel();
    expect([task('a').position().x, nodes.node('a')?.dragging]).toEqual([0, undefined]);
  });

  it('an application that binds one way keeps its own value, and its next one counts', async () => {
    @Component({
      imports: [Probe, WlFlow, WlNode],
      template: `<div wlFlow>
        <app-probe />
        <i wlNode id="a" [position]="position()" [selected]="selected()" [width]="width()" [height]="40"></i>
      </div>`,
    })
    class OneWay {
      readonly position = signal({ x: 0, y: 0 });
      readonly selected = signal(false);
      readonly width = signal(100);
      readonly probe = viewChild.required(Probe);
    }
    const { component, fixture, element } = await render(OneWay);
    const { nodes } = component.probe();
    nodes.updateNode('a', { position: { x: 50, y: 0 }, selected: true, width: 300, type: 'x' });
    await fixture.whenStable();
    expect([component.position().x, component.selected(), component.width()]).toEqual([0, false, 100]);
    // Models hold a value of their own; the size and all other fields are the application's alone.
    expect(nodes.node('a')).toMatchObject({ position: { x: 50 }, selected: true, width: 100 });
    expect(nodes.node('a')).not.toHaveProperty('type');
    expect(element('i').style.width).toBe('100px');
    component.position.set({ x: 7, y: 0 });
    component.selected.set(true);
    component.width.set(120);
    await fixture.whenStable();
    expect(nodes.node('a')).toMatchObject({ position: { x: 7 }, selected: true, width: 120 });
  });

  it('a resize writes the bound size, each side by itself', async () => {
    @Component({
      imports: [Probe, WlFlow, WlNode],
      template: `<div wlFlow>
        <app-probe />
        <i wlNode id="a" [(width)]="width" [(height)]="height"></i>
      </div>`,
    })
    class Sized {
      readonly width = signal(100);
      readonly height = signal(40);
      readonly probe = viewChild.required(Probe);
    }
    const { component, fixture, element } = await render(Sized);
    const { nodes } = component.probe();
    const set = vi.spyOn(component.height, 'set');
    const resize = component.probe().transactions.begin({ label: 'resize' });
    const step = (width: number, height: number): void => {
      const dimensions = { width, height };
      resize.update({
        nodeChanges: [{ id: 'a', type: 'dimensions', dimensions, setAttributes: true, resizing: true }],
      });
    };
    step(150, 40);
    expect([component.width(), nodes.node('a')?.resizing]).toEqual([150, true]);
    expect(set).not.toHaveBeenCalled();
    await fixture.whenStable();
    step(150, 60);
    await fixture.whenStable();
    expect([component.width(), component.height()]).toEqual([150, 60]);
    expect([element('i').style.width, element('i').style.height]).toEqual(['150px', '60px']);
    expect(nodes.node('a')).toMatchObject({ width: 150, height: 60, measured: { width: 150, height: 60 } });
    resize.rollback();
    expect([component.width(), component.height()]).toEqual([100, 40]);
  });
});

describe('a component of the application is the node (US-190-03)', () => {
  /** What the parts of a card found out about their node. */
  @Component({ selector: 'app-inside', template: '{{ id() }} at {{ node.positionAbsoluteX() }}' })
  class Inside {
    protected readonly id = injectNodeId();
    protected readonly node = injectNodeContext();
  }
  @Component({
    selector: 'app-note',
    imports: [Inside, WlHandle],
    hostDirectives: [{ directive: WlNode, inputs: ['id', 'position', 'width', 'height'], outputs: ['positionChange'] }],
    template: '<app-inside /><span wlHandle type="source" id="out"></span>',
  })
  class Note {
    readonly id = injectNodeId();
    readonly node = injectNodeContext();
  }
  @Component({
    selector: 'app-page',
    imports: [Inside, Note, Probe, WlFlow, WlHandle, WlNode, WlViewport],
    template: `<div wlFlow>
      <app-probe />
      <div wlViewport>
        <app-note id="own" [(position)]="own" />
        <section wlNode id="plain" [(position)]="plain">
          <app-inside /><span wlHandle type="source" id="out"></span>
        </section>
      </div>
    </div>`,
  })
  class Page {
    readonly own = signal({ x: 10, y: 0 });
    readonly plain = signal({ x: 200, y: 0 });
    readonly probe = viewChild.required(Probe);
    readonly note = viewChild.required(Note);
  }

  it('without a wrapper, with its handles and its context, as an element with content is', async () => {
    const { component, host, fixture } = await render(Page);
    const { nodes, handles } = component.probe();
    expect(nodes.ids()).toEqual(['own', 'plain']);
    expect(host.querySelector('app-note')?.className).toContain('wl-node');
    const note = component.note();
    expect([note.id(), note.node.positionAbsoluteX()]).toEqual(['own', 10]);
    const texts = () => [...host.querySelectorAll('app-inside')].map((element) => element.textContent);
    expect(texts()).toEqual(['own at 10', 'plain at 200']);
    for (const id of ['own', 'plain']) {
      expect(handles.handlesOf(id)).toMatchObject([{ nodeId: id, id: 'out', type: 'source' }]);
    }
    component.own.set({ x: 11, y: 0 });
    component.plain.set({ x: 201, y: 0 });
    await fixture.whenStable();
    expect(texts()).toEqual(['own at 11', 'plain at 201']);
  });
});

describe('lists, conditions and sub-flows (US-190-04)', () => {
  it('a new item is one node and one view', async () => {
    const { component, fixture, nodes, cards } = await open();
    const before = cards();
    renders.take();
    component.tasks.update((tasks) => [...tasks, task('d', 0, 300)]);
    await fixture.whenStable();
    expect(nodes.ids()).toEqual(['a', 'b', 'c', 'd']);
    expect(cards().slice(0, 3)).toEqual(before);
    expect(Object.keys(renders.take())).toEqual(['d']);
  });

  it('another order of the list is the order on the page, with the same elements', async () => {
    const { component, fixture, cards } = await open();
    const before = cards();
    renders.take();
    component.tasks.update((tasks) => [...tasks].reverse());
    await fixture.whenStable();
    expect(cards()).toEqual([...before].reverse());
    expect(renders.take()).toEqual({});
  });

  it('a child is placed in its parent and moves with it, wherever the parent is in the list', async () => {
    const { component, fixture, nodes, cards, driver } = await open();
    component.tasks.set([task('child', 10, 20, 'parent'), task('parent', 100, 100)]);
    await fixture.whenStable();
    expect([transform(cards()[0]), nodes.children('parent')]).toEqual(['translate(110px, 120px)', ['child']]);
    nodes.setMeasurements(['child', 'parent'].map((id) => ({ id, dimensions: { width: 100, height: 40 } })));
    driver.down({ x: 150, y: 120 }, onNode('parent'));
    driver.move({ x: 160, y: 120 });
    driver.move({ x: 165, y: 120 });
    driver.up();
    await fixture.whenStable();
    expect(transform(cards()[0])).toBe('translate(115px, 120px)');
    expect(component.tasks()[0]?.position()).toEqual({ x: 10, y: 20 });
    expect(component.errors).toEqual([]);
  });
});

describe('edges the application draws (US-190-05)', () => {
  it('have their geometry and the path of their type in the template', async () => {
    @Component({
      imports: [WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode],
      template: `<div wlFlow>
        <svg wlEdgeLayer>
          <g wlEdge id="ab" source="a" target="b" [type]="type()" #edge="wlEdge">
            <path [attr.d]="edge.path()" />
            <text>{{ edge.labelPosition().x }},{{ edge.labelPosition().y }} {{ edge.endpoints()?.targetX }}</text>
          </g>
        </svg>
        <i wlNode id="a" width="100" height="40"><b wlHandle type="source" position="right"></b></i>
        <i wlNode id="b" [position]="to()" width="100" height="40"><b wlHandle type="target" position="left"></b></i>
      </div>`,
    })
    class Drawing {
      readonly type = signal('straight');
      readonly to = signal({ x: 200, y: 0 });
    }
    const { component, fixture, element } = await render(Drawing);
    const shown = () => [element('path').getAttribute('d'), element('text').textContent];
    expect(shown()).toEqual(['M 100,20L 200,20', '150,20 200']);
    component.to.set({ x: 300, y: 0 });
    await fixture.whenStable();
    expect(shown()).toEqual(['M 100,20L 300,20', '200,20 300']);
    component.type.set('step');
    await fixture.whenStable();
    expect(shown()[0]).toMatch(/^M100 20L.*300 20$/);
  });

  it('run again when one of their nodes moves, and no other edge does', async () => {
    const { component, fixture, task } = await open();
    component.links.update((links) => [...links, { id: 'bc', from: 'b', to: 'c' }]);
    await fixture.whenStable();
    renders.take();
    task('c').position.set({ x: 500, y: 0 });
    await fixture.whenStable();
    expect(renders.take()).toEqual({ c: 1, bc: 1 });
  });
});

describe('two sources (US-190-06)', () => {
  /** An element for a node of the array. */
  @Directive({
    selector: '[appShown]',
    hostDirectives: [{ directive: WlNodeView, inputs: ['id'] }],
  })
  class Shown {}

  @Component({
    selector: 'app-page',
    imports: [FlowProvider, Probe, Shown, WlEdge, WlEdgeLayer, WlFlow, WlHandle, WlNode],
    template: `<wl-flow-provider [initialNodes]="array">
      <div wlFlow (flowError)="errors.push($event.code)">
        <app-probe />
        <svg wlEdgeLayer>
          @for (id of links(); track $index) {
            <g wlEdge [id]="id" source="old" target="new" #edge="wlEdge"><path [attr.d]="edge.path()" /></g>
          }
        </svg>
        <i appShown id="old"></i>
        @for (id of ids(); track $index) {
          <i wlNode [id]="id" [position]="{ x: 300, y: 0 }" width="100" height="40">
            <b wlHandle type="target" position="left"></b>
          </i>
        }
      </div>
    </wl-flow-provider>`,
  })
  class Mixed {
    readonly array = [testNode('old', 0, 0)];
    readonly ids = signal(['new']);
    readonly links = signal(['link']);
    readonly errors: string[] = [];
    readonly probe = viewChild.required(Probe);
  }

  it('are one flow, and an edge connects a node of each', async () => {
    const { component, element } = await render(Mixed);
    const { nodes } = component.probe();
    expect(nodes.ids()).toEqual(['old', 'new']);
    expect(element('path').getAttribute('d')).toMatch(/^M50,40 C.* 300,20$/);
    expect(component.errors).toEqual([]);
  });

  it('for one id are reported, and the first one counts', async () => {
    const { component, fixture } = await render(Mixed);
    const { nodes, edges } = component.probe();
    component.ids.set(['old', 'new']);
    await fixture.whenStable();
    expect(nodes.node('old')?.position.x).toBe(0);
    expect(component.errors).toEqual(['102']);
    component.ids.set(['new', 'new']);
    component.links.set(['link', 'link']);
    await fixture.whenStable();
    // The node, the edge, and the handle the second node has as well.
    await expect.poll(() => [...component.errors].sort()).toEqual(['102', '102', '102', 'duplicate-handle']);
    expect([nodes.ids(), edges.ids()]).toEqual([['old', 'new'], ['link']]);
  });
});

describe('the application creates and removes (US-190-07)', () => {
  it('a connection is only told, past the guards', async () => {
    const asked: string[] = [];
    const guards = withGuards({
      canConnect: ({ target }) => {
        asked.push(`can ${target}`);
        return true;
      },
      beforeConnect: ({ target }) => {
        asked.push(`before ${target}`);
        return target !== 'c';
      },
    });
    const { component, driver, edges, fixture, host } = await open(provideWireloom(guards));
    const elements = [...host.querySelectorAll('*')];
    const connect = async (from: string, to: string) => {
      const handle = (nodeId: string, type: 'source' | 'target') =>
        targetOf({ kind: 'handle', nodeId, handleId: null, type });
      driver.down({ x: 100, y: 20 }, handle(from, 'source'));
      driver.move({ x: 150, y: 20 });
      driver.move({ x: 200, y: 120 }, handle(to, 'target'));
      driver.up();
      await fixture.whenStable();
    };
    component.links.set([]);
    await fixture.whenStable();
    await connect('a', 'c');
    expect(component.connected).toEqual([]);
    await connect('a', 'b');
    expect(component.connected).toEqual([{ source: 'a', sourceHandle: null, target: 'b', targetHandle: null }]);
    expect(asked).toContain('can b');
    expect(asked).toContain('before b');
    // The template is the only place an edge comes from.
    expect(edges.ids()).toEqual([]);
    expect([...host.querySelectorAll('*')].filter((element) => !elements.includes(element))).toEqual([]);
    component.links.set([{ id: 'mine', from: 'a', to: 'b' }]);
    await fixture.whenStable();
    expect(edges.ids()).toEqual(['mine']);
  });

  it('an edge follows when the application changes its inputs', async () => {
    const { component, edges, fixture } = await open();
    component.links.set([{ id: 'ab', from: 'a', to: 'c' }]);
    await fixture.whenStable();
    expect(edges.edge('ab')?.target).toBe('c');
    expect(edges.connections({ nodeId: 'b' })).toEqual([]);
    expect(edges.connections({ nodeId: 'c' })).toHaveLength(1);
  });

  it('a deletion asks and tells, and the elements stay until the application removes them', async () => {
    const { component, nodes, edges, cards, fixture } = await open();
    const deletion = component.deletion();
    component.beforeDelete.set(() => false);
    await fixture.whenStable();
    await deletion.deleteElements({ nodes: [{ id: 'a' }] });
    expect(component.deleted).toEqual([]);
    component.beforeDelete.set(undefined);
    await fixture.whenStable();
    await deletion.deleteElements({ nodes: [{ id: 'a' }] });
    expect(component.deleted.map((gone) => [gone.nodes.map(({ id }) => id), gone.edges.map(({ id }) => id)])).toEqual([
      [['a'], ['ab']],
    ]);
    await fixture.whenStable();
    expect([nodes.ids(), edges.ids(), cards().length]).toEqual([['a', 'b', 'c'], ['ab'], 3]);
    component.links.set([]);
    component.tasks.update((tasks) => tasks.filter(({ id }) => id !== 'a'));
    await fixture.whenStable();
    expect([nodes.ids(), edges.ids(), cards().length]).toEqual([['b', 'c'], [], 2]);
  });
});

describe('on the server (US-190-09)', () => {
  it('every node is at its position and every edge has its path, with handles from the template', async () => {
    const html = await renderOnServer(Board);
    expect(html.match(/translate\(\d+px,\d+px\)/g)).toEqual([
      'translate(0px,0px)',
      'translate(200px,100px)',
      'translate(400px,0px)',
    ]);
    expect(html).toMatch(/<path[^>]* d="M100,20 C[^"]* 200,120"/);
    expect(html).not.toContain('visibility');
  });

  it('a handle is in the middle of its side, and the ones of the data come first', async () => {
    @Component({
      selector: 'app-sides',
      imports: [WlEdge, WlFlow, WlHandle, WlNode],
      template: `<div wlFlow>
        <svg>
          @for (id of ['top', 'right', 'bottom', 'left']; track id) {
            <g wlEdge [id]="id" source="a" target="b" [sourceHandle]="id" type="straight" #edge="wlEdge">
              <path [attr.d]="edge.path()" />
            </g>
          }
          <g wlEdge id="unknown" source="unsized" target="b" type="straight" #edge="wlEdge">
            <path class="none" [attr.d]="edge.path()" />
          </g>
        </svg>
        <i wlNode id="a" initialWidth="100" initialHeight="40">
          <b wlHandle id="top" position="top"></b>
          <b wlHandle id="right" position="right"></b>
          <b wlHandle id="bottom" position="bottom"></b>
          <b wlHandle id="left" position="left"></b>
        </i>
        <i wlNode id="b" width="100" height="40" [handles]="[{ type: 'target', position: 'top', x: 9, y: 9 }]">
          <b wlHandle type="target" position="left"></b>
        </i>
        <i wlNode id="unsized"><b wlHandle type="source"></b></i>
      </div>`,
    })
    class Sides {}
    const html = await renderOnServer(Sides);
    expect([...html.matchAll(/ d="M ([\d,.]+)L ([\d,.]+)"/g)].map(([, from, to]) => [from, to])).toEqual([
      ['50,0', '9.5,9'],
      ['100,20', '9.5,9'],
      ['50,40', '9.5,9'],
      ['0,20', '9.5,9'],
    ]);
    expect(html).toMatch(/class="none" d=""/);
  });
});
