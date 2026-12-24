// The application writes its own array, and the flow writes the same array before the next change
// detection. Neither write may be lost. What a browser is needed for is in the spec next to this one.
import { Component, effect, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Edge, Node } from '@wireloom/kernel';
import { injectFlow, provideFlow, type BeforeConnect } from '@wireloom/primitives';
import { FlowHarness, provideWireloomTesting } from '@wireloom/primitives/testing';
import { Handle } from '../handle';
import { WlNodeType } from '../nodes';
import { Wireloom } from './wireloom';

type Counted = Node<{ count: number }>;

const counted = (id: string, x: number): Counted => ({
  id,
  type: 'counted',
  position: { x, y: 0 },
  width: 100,
  height: 40,
  data: { count: 0 },
});
const line = (id: string, source: string, target: string): Edge => ({ id, source, target });

/** What the application of a test has, whichever way it binds its arrays. */
class Application {
  readonly flow = injectFlow<Counted>();
  readonly nodes = signal<Counted[]>([counted('a', 0), counted('b', 200), counted('c', 400)]);
  readonly edges = signal<Edge[]>([line('ab', 'a', 'b')]);
  /** What the application does when it hears of something. */
  readonly handlers = new Map<string, () => void>();
  /** A write from an effect or a hook starts with this. */
  readonly go = signal(false);

  readonly beforeConnect: BeforeConnect = (connection) => {
    this.hear('beforeConnect');
    return connection;
  };
  hear(name: string): void {
    this.handlers.get(name)?.();
  }
  /** The write that must not be lost: into a node that is there, and a new one. */
  readonly write = (): void => {
    this.nodes.update((nodes) => [
      ...nodes.map((node) => (node.id === 'a' ? { ...node, data: { count: node.data.count + 1 } } : node)),
      ...(nodes.some(({ id }) => id === 'new') ? [] : [counted('new', 600)]),
    ]);
  };
  readonly writeEdges = (): void => {
    this.edges.update((edges) => [
      ...edges.map((edge) => (edge.id === 'ab' ? { ...edge, label: 'written' } : edge)),
      line('bc', 'b', 'c'),
    ]);
  };
}

@Component({
  imports: [Handle, Wireloom, WlNodeType],
  providers: [provideFlow()],
  template: `
    <wire-loom
      [(nodes)]="nodes"
      [(edges)]="edges"
      [beforeConnect]="beforeConnect"
      (nodeChanges)="hear('nodeChanges')"
      (edgeChanges)="hear('edgeChanges')"
      (nodeClick)="hear('nodeClick')"
      (edgeClick)="hear('edgeClick')"
      (connect)="hear('connect')"
      (connectEnd)="hear('connectEnd')"
      (nodeDragStart)="hear('nodeDragStart')"
      (nodeDrag)="hear('nodeDrag')"
      (nodeDragStop)="hear('nodeDragStop')"
      (selectionChange)="hear('selectionChange')"
    >
      <ng-template wlNodeType="counted" let-node>
        <wl-handle type="target" position="left" />
        <wl-handle type="source" position="right" />
        <button type="button" (click)="hear('button')">{{ node.data['count'] }}</button>
      </ng-template>
    </wire-loom>
  `,
})
class TwoWay extends Application {}

@Component({
  imports: [Handle, Wireloom, WlNodeType],
  providers: [provideFlow()],
  template: `
    <wire-loom
      [nodes]="nodes()"
      [edges]="edges()"
      (nodesChange)="hear('nodesChange'); nodes.set($event)"
      (edgesChange)="hear('edgesChange'); edges.set($event)"
      [beforeConnect]="beforeConnect"
      (nodeChanges)="hear('nodeChanges')"
      (edgeChanges)="hear('edgeChanges')"
      (nodeClick)="hear('nodeClick')"
      (edgeClick)="hear('edgeClick')"
      (connect)="hear('connect')"
      (connectEnd)="hear('connectEnd')"
      (nodeDragStart)="hear('nodeDragStart')"
      (nodeDrag)="hear('nodeDrag')"
      (nodeDragStop)="hear('nodeDragStop')"
      (selectionChange)="hear('selectionChange')"
    >
      <ng-template wlNodeType="counted" let-node>
        <wl-handle type="target" position="left" />
        <wl-handle type="source" position="right" />
        <button type="button" (click)="hear('button')">{{ node.data['count'] }}</button>
      </ng-template>
    </wire-loom>
  `,
})
class WithEvents extends Application {}

describe.each([
  ['[(nodes)]', TwoWay],
  ['[nodes] and (nodesChange)', WithEvents],
])('with %s', (_, page) => {
  let fixture: ComponentFixture<Application>;
  let app: Application;
  let flow: FlowHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    fixture = TestBed.createComponent<Application>(page);
    app = fixture.componentInstance;
    flow = FlowHarness.find(fixture);
    await flow.settle();
  });

  const node = (id: string): Counted | undefined => app.nodes().find((entry) => entry.id === id);
  const edge = (id: string): Edge | undefined => app.edges().find((entry) => entry.id === id);

  /** The write of the application is there `times` times, in its array, in the flow and on the page. */
  async function expectWritten(times = 1): Promise<void> {
    await flow.settle();
    expect(app.nodes().map(({ id }) => id)).toContain('new');
    expect(node('a')?.data.count).toBe(times);
    expect(app.flow.getNodes()).toEqual(app.nodes());
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-id="a"] button')?.textContent).toBe(String(times));
  }
  async function expectEdgesWritten(): Promise<void> {
    await flow.settle();
    expect(edge('ab')?.label).toBe('written');
    expect(edge('bc')).toBeDefined();
    expect(app.flow.getEdges()).toEqual(app.edges());
  }

  describe('a handler of the application writes, then the flow', () => {
    it('a button in a node that the same click selects', async () => {
      app.handlers.set('button', app.write);
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-id="b"] button')?.click();
      await expectWritten();
      expect(node('b')?.selected).toBe(true);
    });

    it('a button that writes the edges and deselects one with the same click', async () => {
      await flow.edge('ab').click();
      expect(edge('ab')?.selected).toBe(true);
      app.handlers.set('button', app.writeEdges);
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-id="b"] button')?.click();
      await expectEdgesWritten();
      expect(edge('ab')?.selected).toBe(false);
    });

    it('(nodeClick)', async () => {
      app.handlers.set('nodeClick', app.write);
      await flow.node('b').click();
      await expectWritten();
      expect(node('b')?.selected).toBe(true);
    });

    it('(edgeClick)', async () => {
      app.handlers.set('edgeClick', app.writeEdges);
      await flow.edge('ab').click();
      await expectEdgesWritten();
      expect(edge('ab')?.selected).toBe(true);
    });

    it.each(['beforeConnect', 'connect', 'connectEnd', 'edgeChanges'])('%s', async (name) => {
      let first = true;
      app.handlers.set(name, () => {
        if (first) {
          app.write();
          app.edges.update((edges) => [...edges, line('bc', 'b', 'c')]);
        }
        first = false;
      });
      await flow.connect({ source: 'a', target: 'c' });
      await expectWritten();
      expect(app.edges().map(({ source, target }) => source + target)).toEqual(
        expect.arrayContaining(['ab', 'bc', 'ac']),
      );
      expect(app.edges()).toHaveLength(3);
    });

    it.each(['nodeDragStart', 'nodeDrag', 'nodeDragStop'])('%s', async (name) => {
      let first = true;
      app.handlers.set(name, () => {
        if (first) app.write();
        first = false;
      });
      await flow.node('b').drag({ x: 30, y: 20 });
      await expectWritten();
      expect(node('b')?.position).toEqual({ x: 230, y: 20 });
    });

    it('(nodeChanges)', async () => {
      let first = true;
      app.handlers.set('nodeChanges', () => {
        if (first) app.write();
        first = false;
      });
      app.flow.updateNode('b', { selected: true });
      await expectWritten();
      expect(node('b')?.selected).toBe(true);
    });

    it('(selectionChange), with a call in the same handler', async () => {
      let first = true;
      app.handlers.set('selectionChange', () => {
        if (!first) return;
        first = false;
        app.write();
        app.flow.updateNode('c', { className: 'called' });
      });
      await flow.node('b').click();
      await expectWritten();
      expect(node('b')?.selected).toBe(true);
      expect(node('c')?.className).toBe('called');
    });
  });

  describe('the application writes and calls the flow', () => {
    it.each<[string, (app: Application) => void, (app: Application) => void]>([
      [
        'addNodes',
        ({ flow: own }) => {
          own.addNodes(counted('called', 0));
        },
        () => {
          expect(node('called')).toBeDefined();
        },
      ],
      [
        'updateNode',
        ({ flow: own }) => {
          own.updateNode('a', { className: 'called' });
        },
        () => {
          expect(node('a')?.className).toBe('called');
        },
      ],
      [
        'updateNode of a node it has just written',
        ({ flow: own }) => {
          own.updateNode('new', { className: 'called' });
        },
        () => {
          expect(node('new')?.className).toBe('called');
        },
      ],
      [
        'setNodes',
        ({ flow: own }) => {
          own.setNodes((nodes) => nodes.map((entry) => ({ ...entry, className: 'called' })));
        },
        () => {
          expect(app.nodes().every(({ className }) => className === 'called')).toBe(true);
        },
      ],
      [
        'transact',
        ({ flow: own }) => {
          own.transact(() => {
            own.updateNode('a', { className: 'called' });
            own.addNodes(counted('called', 0));
          });
        },
        () => {
          expect(node('a')?.className).toBe('called');
          expect(node('called')).toBeDefined();
        },
      ],
      [
        'fitView',
        ({ flow: own }) => {
          void own.fitView();
        },
        () => undefined,
      ],
    ])('%s', async (_name, call, expectCalled) => {
      app.write();
      call(app);
      // On the next line, as without a write before.
      expectCalled(app);
      await expectWritten();
      expectCalled(app);
    });

    it('updateNodeData counts on from what was written', async () => {
      app.write();
      app.flow.updateNodeData('a', ({ data }) => ({ count: data.count + 1 }));
      expect(node('a')?.data.count).toBe(2);
      await expectWritten(2);
    });

    it('in turns, more often than a render may follow another at once', async () => {
      for (let turn = 0; turn < 150; turn += 1) {
        app.write();
        app.flow.addNodes(counted(`turn-${String(turn)}`, turn));
      }
      await expectWritten(150);
      expect(app.nodes()).toHaveLength(154);
    });

    it('addEdges and updateEdge', async () => {
      app.writeEdges();
      app.flow.addEdges(line('ac', 'a', 'c'));
      app.flow.updateEdge('bc', { className: 'called' });
      expect(edge('ac')).toBeDefined();
      await expectEdgesWritten();
      expect(edge('ac')).toBeDefined();
      expect(edge('bc')?.className).toBe('called');
    });

    it('deleteElements, which writes nodes and edges', async () => {
      app.write();
      app.edges.update((edges) => [...edges, line('bc', 'b', 'c')]);
      await app.flow.deleteElements({ nodes: [{ id: 'b' }] });
      await expectWritten();
      expect(node('b')).toBeUndefined();
      expect(edge('ab')).toBeUndefined();
    });

    it('in an effect, where nothing can be rendered', async () => {
      TestBed.runInInjectionContext(() =>
        effect(() => {
          if (!app.go()) return;
          app.write();
          app.flow.updateNode('b', { className: 'called' });
          app.flow.addNodes(counted('called', 0));
          app.flow.updateEdge('ab', { className: 'called' });
        }),
      );
      app.go.set(true);
      await expectWritten();
      expect(node('b')?.className).toBe('called');
      expect(node('called')).toBeDefined();
      expect(edge('ab')?.className).toBe('called');
    });
  });

  describe('the application writes before', () => {
    it('a key that deletes', async () => {
      await flow.node('b').click();
      app.write();
      app.edges.update((edges) => [...edges, line('ac', 'a', 'c')]);
      await flow.press('Backspace');
      await expectWritten();
      expect(node('b')).toBeUndefined();
      expect(edge('ab')).toBeUndefined();
      expect(edge('ac')).toBeDefined();
    });

    it('an arrow key', async () => {
      await flow.node('b').click();
      app.write();
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-id="b"]')?.focus();
      await flow.press('ArrowRight');
      await expectWritten();
      expect(node('b')?.position.x).toBeGreaterThan(200);
    });

    it('a frame of a drag', async () => {
      const [from, to] = [flow.node('b').bounds(), { x: 30, y: 20 }];
      app.handlers.set('nodeDrag', app.write);
      await flow.node('b').drag(to);
      await flow.settle();
      expect(app.nodes().map(({ id }) => id)).toContain('new');
      expect(node('a')?.data.count).toBeGreaterThan(0);
      expect(node('b')?.position).toEqual({ x: from.x + to.x, y: to.y });
    });
  });
});

describe('with [nodes] and (nodesChange)', () => {
  it('a handler of (nodesChange) writes the edges the same transaction changes', async () => {
    TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
    const fixture = TestBed.createComponent(WithEvents);
    const app = fixture.componentInstance;
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    app.handlers.set('nodesChange', () => {
      app.edges.update((edges) => [...edges.filter(({ id }) => id !== 'ac'), line('ac', 'a', 'c')]);
    });
    await app.flow.deleteElements({ nodes: [{ id: 'b' }] });
    await flow.settle();
    expect(app.nodes().map(({ id }) => id)).toEqual(['a', 'c']);
    expect(app.edges().map(({ id }) => id)).toEqual(['ac']);
    expect(app.flow.getEdges()).toEqual(app.edges());
  });
});
