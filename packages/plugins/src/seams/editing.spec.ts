import { Component, DestroyRef, Directive, InjectionToken, inject, signal } from '@angular/core';
import {
  FlowProvider,
  ID_FACTORY,
  WlNoKey,
  WlPortal,
  Wireloom,
  gesturePriorities,
  injectFlow,
  injectFlowEvent,
  injectFlowRuntime,
  provideFlowGesture,
  provideWireloom,
  replaceChange,
  withDragModifiers,
  withGestures,
  type FlowGesture,
  type GestureClaim,
  type Node,
  type PointerSample,
  type XYPosition,
} from '@wireloom/core';
import { NodeResizeControl } from '@wireloom/core/node-resizer';
import { Page, bound, open } from './flow.test-d';

@Component({ imports: [Wireloom], template: `<wire-loom ${bound} />` })
class Plain extends Page {}

describe('WP-402, the clipboard', () => {
  /** Copies the selection with new ids. */
  @Directive({ selector: '[appCopy]' })
  class Copy {
    constructor() {
      const flow = injectFlow();
      const newId = inject(ID_FACTORY);
      const { commands, keymap } = injectFlowRuntime();
      const ends = [
        commands.register({
          id: 'clipboard.duplicate',
          execute: () => {
            const nodes = flow.getSelectedNodes();
            const ids = new Map(nodes.map((node) => [node.id, newId('node', node)]));
            const nameOf = (id: string) => ids.get(id) ?? id;
            flow.transact(
              () => {
                flow.addNodes(
                  nodes.map(({ parentId, ...node }) => ({
                    ...node,
                    id: nameOf(node.id),
                    ...(parentId !== undefined && { parentId: nameOf(parentId) }),
                  })),
                );
                const inside = flow.getEdges().filter((edge) => ids.has(edge.source) && ids.has(edge.target));
                flow.addEdges(
                  inside.map((edge) => ({
                    ...edge,
                    id: newId('edge', edge),
                    source: nameOf(edge.source),
                    target: nameOf(edge.target),
                  })),
                );
              },
              { label: 'clipboard.duplicate' },
            );
          },
        }),
        keymap.bind({ keyCode: 'Control+d', command: 'clipboard.duplicate' }),
      ];
      inject(DestroyRef).onDestroy(() => {
        for (const end of ends) end();
      });
    }
  }
  @Component({ imports: [Copy, Wireloom], template: `<wire-loom appCopy ${bound} />` })
  class Copying extends Page {}

  it('duplicates a parent, its child and the edge between them in one step, on a key', async () => {
    const { flow, page, steps } = await open(Copying, [], ({ nodes, edges }) => {
      nodes.set([
        { id: 'group', position: { x: 0, y: 0 }, data: {}, selected: true },
        { id: 'child', parentId: 'group', position: { x: 5, y: 5 }, data: {}, selected: true },
      ]);
      edges.set([{ id: 'e', source: 'group', target: 'child' }]);
    });
    await flow.press('Control+d');
    expect(steps).toHaveLength(1);
    const [, , group, child] = page.nodes();
    expect(group?.id).toMatch(/^test-node/);
    expect(child?.parentId).toBe(group?.id);
    expect(page.edges()[1]).toMatchObject({ source: group?.id, target: child?.id });
  });
});

describe('WP-403, helper lines', () => {
  @Directive({
    selector: 'wire-loom[appSnap], wl-flow-provider[appSnap]',
    providers: [
      provideWireloom(
        withDragModifiers((positions) => new Map([...positions].map(([id, { y }]) => [id, { x: 100, y }]))),
      ),
    ],
  })
  class Snap {}
  @Component({ imports: [Snap, Wireloom], template: `<wire-loom appSnap ${bound} />` })
  class OnFlow extends Page {}
  @Component({
    imports: [FlowProvider, Snap, Wireloom],
    template: `<wl-flow-provider appSnap><wire-loom ${bound} /></wl-flow-provider>`,
  })
  class OnProvider extends Page {}

  it.each([OnFlow, OnProvider])('moves a dragged node with a drag modifier from a directive', async (page) => {
    const { flow } = await open(page);
    await flow.node('a').drag({ x: 30, y: 40 });
    expect(flow.node('a').position()).toEqual({ x: 100, y: 40 });
  });

  it('changes a resize in an interceptor, with one step at the end', async () => {
    @Component({
      imports: [NodeResizeControl, Wireloom],
      template: `<wire-loom ${bound}><wl-node-resize-control nodeId="a" class="control" /></wire-loom>`,
    })
    class Resizing extends Page {}
    const { flow, page, root, steps } = await open(Resizing);
    const gestures: (string | undefined)[] = [];
    flow.runtime.transactions.intercept((changes, next, meta) => {
      gestures.push(meta.gesture);
      next({
        ...changes,
        nodeChanges: changes.nodeChanges.map((change) =>
          change.type === 'dimensions' && change.dimensions
            ? { ...change, dimensions: { ...change.dimensions, width: 200 } }
            : change,
        ),
      });
    });
    const control = root.querySelector('.control');
    if (!control) throw new Error('No control.');
    flow.driver.drag({ x: 150, y: 40 }, { x: 190, y: 90 }, { on: control });
    await flow.settle();
    expect(new Set(gestures)).toEqual(new Set(['resize']));
    expect(page.nodes()[0]).toMatchObject({ width: 200, height: 90 });
    expect(steps).toHaveLength(1);
  });
});

describe('WP-406, the palette', () => {
  @Component({
    imports: [FlowProvider, Wireloom],
    template: `<wl-flow-provider><button type="button">new</button><wire-loom ${bound} /></wl-flow-provider>`,
  })
  class Palette extends Page {}

  it('adds a node where a pointer outside the flow is let go', async () => {
    const { flow, page, steps } = await open(Palette);
    await flow.zoom(2, { x: 0, y: 0 });
    const { viewport, nodes } = flow.runtime;
    const at: XYPosition = { x: 300, y: 200 };
    const position = viewport.screenToFlowPosition(at);
    nodes.addNodes({ id: 'new', position, data: {} });
    await flow.settle();
    expect(viewport.flowToScreenPosition(position)).toEqual(at);
    expect(page.nodes().at(-1)).toMatchObject({ id: 'new', position });
    expect(steps).toHaveLength(1);
  });
});

describe('WP-408, collaboration', () => {
  it('applies a remote change during a local drag, as a step of its own', async () => {
    const { flow, page, steps } = await open(Plain);
    const { transactions } = flow.runtime;
    const local = transactions.begin({ gesture: 'node-drag' });
    local.update({ nodeChanges: [{ id: 'a', type: 'position', position: { x: 10, y: 0 }, dragging: true }] });
    const remote = transactions.begin({ origin: 'remote' });
    remote.update({ nodeChanges: [{ id: 'b', type: 'position', position: { x: 700, y: 0 } }] });
    transactions.commit(
      { nodeChanges: [{ id: 'c', type: 'add', item: { id: 'c', position: { x: 0, y: 300 }, data: {} } }] },
      { origin: 'remote' },
    );
    remote.commit();
    local.update({ nodeChanges: [{ id: 'a', type: 'position', position: { x: 20, y: 0 }, dragging: true }] });
    local.commit();
    await flow.settle();
    expect(page.nodes().map(({ id, position }) => [id, position.x])).toEqual([
      ['a', 20],
      ['o', 300],
      ['b', 700],
      ['c', 0],
    ]);
    const byOrigin = steps.map(({ meta, nodeChanges }) => [meta.origin, nodeChanges.map(({ type }) => type)]);
    expect(byOrigin).toEqual([
      ['remote', ['add']],
      ['remote', ['position']],
      ['user', ['position']],
    ]);
  });
});

describe('WP-411, groups', () => {
  @Directive({ selector: '[appJoin]' })
  class Join {
    constructor() {
      const { nodes, transactions } = injectFlowRuntime();
      const end = transactions.intercept((changes, next, meta) => {
        const joined = changes.nodeChanges.flatMap((change) => {
          if (change.type !== 'position' || change.dragging !== false || meta.gesture !== 'node-drag') return [];
          const node = nodes.node(change.id);
          return node ? [replaceChange<Node>({ ...node, parentId: 'o', position: { x: 5, y: 5 } })] : [];
        });
        next({ ...changes, nodeChanges: [...changes.nodeChanges, ...joined] });
      });
      inject(DestroyRef).onDestroy(end);
    }
  }
  @Component({ imports: [Join, Wireloom], template: `<wire-loom appJoin ${bound} />` })
  class Joining extends Page {}

  it('gives a dropped node a new parent in the step of the drag, and the inverse takes it back', async () => {
    const { flow, page, steps } = await open(Joining);
    const moved = () => page.nodes().find(({ id }) => id === 'a');
    const before = moved();
    await flow.node('a').drag({ x: 30, y: 40 });
    expect(moved()).toMatchObject({ parentId: 'o', position: { x: 5, y: 5 } });
    const [step] = steps.filter(({ meta }) => meta.gesture === 'node-drag');
    flow.runtime.transactions.commit(step?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(moved()?.position).toEqual(before?.position);
    expect(moved()?.parentId).toBeUndefined();
  });

  it('hides nodes and joins their edges to another one in one step', async () => {
    const { flow, page, root, steps } = await open(Plain);
    const { nodes, edges, transactions } = flow.runtime;
    transactions.transact(() => {
      nodes.updateNode('b', { hidden: true });
      edges.updateEdge('ab', { target: 'o' });
    });
    await flow.settle();
    expect(root.querySelectorAll('.angular-flow__node')).toHaveLength(2);
    expect(flow.edge('ab').exists()).toBe(true);
    transactions.commit(steps[0]?.inverse ?? {}, { origin: 'history' });
    await flow.settle();
    expect(steps).toHaveLength(2);
    expect(page.edges()).toEqual([{ id: 'ab', source: 'a', target: 'b' }]);
  });
});

describe('WP-412, the lasso', () => {
  class Lasso implements FlowGesture {
    readonly name = 'lasso';
    readonly priority = gesturePriorities.marquee + 1;
    private readonly runtime = injectFlowRuntime();

    recognize({ flow: from, target }: PointerSample): GestureClaim | null {
      if (target.part.kind !== 'pane') return null;
      return {
        threshold: { distance: 1 },
        start: () => {
          const live = this.runtime.transactions.begin({ gesture: this.name });
          return {
            move: () => undefined,
            end: (last) => {
              const area = { ...from, width: last.flow.x - from.x, height: last.flow.y - from.y };
              const nodeChanges = this.runtime.spatial
                .nodesIn(area)
                .map((id) => ({ id, type: 'select' as const, selected: true }));
              live.update({ nodeChanges });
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
  const LASSO = new InjectionToken<FlowGesture>('lasso');
  /** Made by the injector of the directive, so that a switch of the directive can turn it off. */
  @Directive({ selector: '[appLasso]', providers: [{ provide: LASSO, useFactory: () => new Lasso() }] })
  class WithLasso {
    constructor() {
      inject(DestroyRef).onDestroy(injectFlowRuntime().input.addGesture(inject(LASSO)));
    }
  }
  @Component({ imports: [Wireloom, WithLasso], template: `<wire-loom appLasso ${bound} />` })
  class FromDirective extends Page {}

  it('claims a press on the pane before the viewport does, from a directive and from a provider', async () => {
    const { flow } = await open(FromDirective);
    flow.driver.drag({ x: -10, y: -10 }, { x: 500, y: 100 });
    await flow.settle();
    expect(flow.viewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(flow.runtime.nodes.selectedIds()).toEqual(['a', 'o']);
  });

  it('takes the place of the marquee', async () => {
    const { flow } = await open(Plain, [
      provideFlowGesture(Lasso),
      provideWireloom(withGestures({ remove: 'marquee' })),
    ]);
    flow.driver.drag({ x: -10, y: -10 }, { x: 500, y: 100 });
    await flow.settle();
    expect(flow.runtime.nodes.selectedIds()).toEqual(['a', 'o']);
  });
});

describe('WP-413, context menus', () => {
  @Component({
    selector: 'app-menu',
    imports: [WlNoKey, WlPortal],
    template: `<div *wlPortal="'viewport-front'">
      @if (at(); as id) {
        <div role="menu" wlNoKey>
          <button type="button" role="menuitem" [disabled]="!canDelete()" (click)="remove()">Delete {{ id }}</button>
        </div>
      }
    </div>`,
  })
  class Menu {
    private readonly commands = injectFlowRuntime().commands;
    readonly at = signal<string | null>(null);
    readonly canDelete = this.commands.canExecute('selection.delete');
    constructor() {
      injectFlowEvent('nodeContextMenu', ({ event, node }) => {
        event.preventDefault();
        this.at.set(node.id);
      });
      injectFlowEvent('moveStart', () => {
        this.at.set(null);
      });
    }
    remove(): void {
      void this.commands.execute('selection.delete');
    }
  }
  @Component({ imports: [Menu, Wireloom], template: `<wire-loom ${bound}><app-menu /></wire-loom>` })
  class WithMenu extends Page {}

  /** The context menu key and Shift+F10 are this event too, on the element that has the focus. */
  const ask = (element: Element) =>
    element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 0 }));

  it('opens on the focused node, follows a command, keeps its keys and closes when the flow moves', async () => {
    const { flow, page, root } = await open(WithMenu);
    const entry = () => root.querySelector<HTMLButtonElement>('[role=menuitem]');
    expect(ask(flow.node('a').element)).toBe(false);
    await flow.settle();
    expect(entry()?.disabled).toBe(true);
    await flow.node('a').click();
    await flow.settle();
    ask(flow.node('a').element);
    await flow.settle();
    expect(entry()?.disabled).toBe(false);
    entry()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    await flow.settle();
    expect(page.nodes()).toHaveLength(3);
    entry()?.click();
    await flow.settle();
    expect(page.nodes().map(({ id }) => id)).toEqual(['o', 'b']);
    await flow.pan({ x: 20, y: 0 });
    expect(entry()).toBeNull();
  });
});
