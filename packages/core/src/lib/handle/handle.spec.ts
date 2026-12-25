import { Component, effect, signal, viewChild } from '@angular/core';
import { By } from '@angular/platform-browser';
import {
  initialConnection,
  type Connection,
  type Edge,
  type HandleRef,
  type Node,
  type Position,
} from '@wireloom/kernel';
import { ConnectionState, EdgesState, FLOW_OVERRIDES, WlFlow, type FlowErrorEvent } from '@wireloom/primitives';
import { provideFake, render, renderOnServer, testNode } from '../../../../primitives/src/lib/testing-internal';
import { Wireloom } from '../flow';
import { WlNodeType } from '../nodes';
import { Handle } from './index';

@Component({
  imports: [Handle, WlNodeType, Wireloom],
  template: `
    <wire-loom id="f" [(nodes)]="nodes" [(edges)]="edges" [noPanClass]="noPan()">
      <ng-template wlNodeType="custom">
        @if (shown()) {
          <wl-handle
            [type]="type()"
            [position]="position()"
            [id]="id()"
            [connectable]="connectable()"
            [connectableStart]="start()"
            [connectableEnd]="end()"
            (connect)="log.push(['connect', $event])"
            (disconnect)="log.push(['disconnect', $event])"
            >x</wl-handle
          >
        }
      </ng-template>
    </wire-loom>
  `,
})
class Page {
  readonly nodes = signal<Node[]>([testNode('a', 0, 0, { type: 'custom' }), testNode('b', 0, 100)]);
  readonly edges = signal<Edge[]>([{ id: 'first', source: 'a', target: 'b', sourceHandle: 'out' }]);
  readonly noPan = signal('nopan');
  readonly shown = signal(true);
  readonly type = signal<'source' | 'target'>('source');
  readonly position = signal<Position>('right');
  readonly id = signal<string | null>('out');
  readonly connectable = signal(true);
  readonly start = signal(true);
  readonly end = signal(true);
  readonly log: [string, Connection][] = [];
}

async function page() {
  const connection = signal<ReturnType<ConnectionState['connection']>>(initialConnection);
  const clickStart = signal<HandleRef | null>(null);
  const rendered = await render(Page, [
    { provide: FLOW_OVERRIDES, useValue: [provideFake(ConnectionState, { connection, ends: connection, clickStart })] },
  ]);
  const { element, fixture } = rendered;
  const handle = () => element('[data-id="a"] wl-handle');
  return {
    ...rendered,
    connection,
    clickStart,
    handle,
    classes: () => [...handle().classList].sort(),
    attributes: () =>
      Object.fromEntries(
        [...handle().attributes].filter(({ name }) => name.startsWith('data-')).map(({ name, value }) => [name, value]),
      ),
    settle: () => fixture.whenStable(),
  };
}

const always = ['angular-flow__handle', 'nodrag', 'nopan', 'wl-handle'];
const idle = ['connectable', 'connectablestart', 'connectableend', 'connectionindicator'];

describe('<wl-handle>', () => {
  it('has the classes of upstream', async () => {
    const { classes, component, handle, settle } = await page();
    expect(handle().textContent).toBe('x');
    expect(classes()).toEqual([...always, ...idle, 'angular-flow__handle-right', 'source'].sort());
    component.type.set('target');
    component.position.set('top');
    component.start.set(false);
    component.noPan.set('still quiet');
    await settle();
    expect(classes()).toEqual(
      [
        ...['angular-flow__handle', 'nodrag', 'wl-handle', 'still', 'quiet', 'angular-flow__handle-top', 'target'],
        ...['connectable', 'connectableend'],
      ].sort(),
    );
    component.start.set(true);
    component.connectable.set(false);
    component.end.set(false);
    await settle();
    expect(classes()).toContain('connectablestart');
    expect(classes()).not.toEqual(expect.arrayContaining(['connectable']));
    expect(classes()).not.toContain('connectableend');
    expect(classes()).not.toContain('connectionindicator');
  });

  it('has the attributes of upstream', async () => {
    const { attributes, component, settle } = await page();
    expect(attributes()).toEqual({
      'data-handleid': 'out',
      'data-nodeid': 'a',
      'data-handlepos': 'right',
      'data-id': 'f-a-out-source',
    });
    component.id.set(null);
    component.type.set('target');
    component.position.set('left');
    await settle();
    expect(attributes()).toEqual({ 'data-nodeid': 'a', 'data-handlepos': 'left', 'data-id': 'f-a-null-target' });
  });

  it('shows the connection the user is making', async () => {
    const { classes, clickStart, connection, settle } = await page();
    const states = ['clickconnecting', 'connectingfrom', 'connectingto', 'valid', 'connectionindicator'];
    const shown = async () => {
      await settle();
      return states.filter((name) => classes().includes(name));
    };
    const here = {
      nodeId: 'a',
      id: 'out',
      type: 'source',
      position: 'right',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    } as const;
    const there = { ...here, nodeId: 'b', id: null, type: 'target' } as const;
    const connecting = (from: object, to: object | null, isValid: boolean | null) =>
      ({ ...initialConnection, inProgress: true, fromHandle: from, toHandle: to, isValid }) as never;
    connection.set(connecting(here, null, null));
    expect(await shown()).toEqual(['connectingfrom']);
    connection.set(connecting(there, here, false));
    expect(await shown()).toEqual(['connectingto', 'connectionindicator']);
    connection.set(connecting(there, here, true));
    expect(await shown()).toEqual(['connectingto', 'valid', 'connectionindicator']);
    connection.set(initialConnection);
    clickStart.set({ nodeId: 'a', handleId: 'out', type: 'source' });
    expect(await shown()).toEqual(['clickconnecting', 'connectionindicator']);
    clickStart.set(null);
    expect(await shown()).toEqual(['connectionindicator']);
  });

  it('tells of the edges that come to it and leave it', async () => {
    const { component, settle } = await page();
    const { edges, log } = component;
    expect(log).toEqual([]);
    const connection = { source: 'a', sourceHandle: 'out', target: 'b', targetHandle: null };
    edges.update((list) => [
      ...list,
      { id: 'second', source: 'a', sourceHandle: 'out', target: 'a' },
      { id: 'elsewhere', source: 'a', target: 'b', sourceHandle: 'other' },
    ]);
    await settle();
    expect(log.splice(0)).toEqual([['connect', expect.objectContaining({ ...connection, target: 'a' })]]);
    edges.update((list) => list.map((edge) => ({ ...edge, animated: true })));
    await settle();
    expect(log).toEqual([]);
    edges.update((list) => list.filter(({ id }) => id !== 'first'));
    await settle();
    expect(log.splice(0)).toEqual([['disconnect', expect.objectContaining(connection)]]);
  });

  it('reports the error of upstream outside a node, and is still drawn', async () => {
    @Component({
      imports: [Handle, WlFlow],
      template: '<div wlFlow id="f" (flowError)="errors.push($event)"><wl-handle type="target" /></div>',
    })
    class Lost {
      readonly errors: FlowErrorEvent[] = [];
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { component, element } = await render(Lost);
    expect(component.errors.map(({ code }) => code)).toEqual(['010']);
    expect(element('wl-handle').getAttribute('data-id')).toBe('f-null-null-target');
    expect(element('wl-handle').hasAttribute('data-nodeid')).toBe(false);
    warn.mockRestore();
  });
});

describe('what a handle costs', () => {
  @Component({
    imports: [Wireloom],
    template: '<wire-loom id="f" [(nodes)]="nodes" [(edges)]="edges" />',
  })
  class Plain {
    readonly nodes = signal<Node[]>(Array.from({ length: 5 }, (_, index) => testNode(`n${String(index)}`, 0, index)));
    readonly edges = signal<Edge[]>([{ id: 'e', source: 'n0', target: 'n1' }]);
  }

  it('is one write of its classes, and no look at the edges while nobody listens', async () => {
    const { component, fixture } = await render(Plain);
    const page = fixture.nativeElement as HTMLElement;
    const flow = fixture.debugElement.query(By.directive(Wireloom)).injector;
    const connections = vi.spyOn(flow.get(EdgesState), 'connections');
    const add = vi.spyOn(DOMTokenList.prototype, 'add');
    component.nodes.update((nodes) => [...nodes, testNode('new', 0, 9)]);
    await fixture.whenStable();
    const lists = [...page.querySelectorAll('[data-id="new"] wl-handle')].map(({ classList }) => classList);
    expect(lists).toHaveLength(2);
    expect(lists.map((list) => add.mock.contexts.filter((other) => other === list).length)).toEqual([1, 1]);
    expect(connections).not.toHaveBeenCalled();
  });

  it('is no list of classes of its own: handles that look the same share it', async () => {
    const { component, fixture } = await render(Plain);
    const contains = vi.spyOn(Array.prototype, 'includes');
    // The handles are written again, and find the list they have written last.
    component.nodes.update((nodes) => nodes.map((node) => ({ ...node, data: { ...node.data } })));
    await fixture.whenStable();
    const asked = contains.mock.contexts.filter((list) => (list as unknown[]).includes('connectablestart'));
    contains.mockRestore();
    expect(asked).toEqual([]);
  });

  it('is a look at the edges from the first listener on, also when it is added in an effect', async () => {
    @Component({ selector: 'app-late', imports: [Handle], template: '<wl-handle type="source" />' })
    class Late {
      readonly handle = viewChild.required(Handle);
      static readonly log: Connection[] = [];
      constructor() {
        effect(() => {
          this.handle().connect.subscribe((connection) => Late.log.push(connection));
        });
      }
    }
    @Component({
      imports: [Late, WlNodeType, Wireloom],
      template: `<wire-loom id="f" [nodes]="nodes" [(edges)]="edges">
        <ng-template wlNodeType="custom"><app-late /></ng-template>
      </wire-loom>`,
    })
    class LatePage {
      readonly nodes = [testNode('a', 0, 0, { type: 'custom' })];
      readonly edges = signal<Edge[]>([]);
    }
    const { component, fixture } = await render(LatePage);
    expect(Late.log).toEqual([]);
    component.edges.set([{ id: 'e', source: 'a', target: 'a' }]);
    await fixture.whenStable();
    expect(Late.log).toEqual([expect.objectContaining({ source: 'a', target: 'a' })]);
  });
});

describe('the server', () => {
  @Component({
    selector: 'app-server',
    imports: [Wireloom],
    template: '<wire-loom id="f" width="600" height="400" [nodes]="nodes" [edges]="edges" />',
  })
  class ServerPage {
    protected readonly nodes = [
      testNode('a', 0, 0),
      testNode('b', 0, 100),
      { id: 'c', position: { x: 0, y: 200 }, data: { label: 'c' } },
    ];
    protected readonly edges: Edge[] = [
      { id: 'a-b', source: 'a', target: 'b', type: 'straight' },
      { id: 'b-c', source: 'b', target: 'c' },
    ];
  }

  it('sends the handles, and the edges of the nodes that declare theirs', async () => {
    const html = await renderOnServer(ServerPage);
    const handles = html.match(/<wl-handle[^>]*>/g) ?? [];
    expect(handles).toHaveLength(6);
    expect(handles[1]).toContain('data-id="f-a-null-source"');
    expect(handles[1]).toMatch(/class="[^"]*angular-flow__handle-bottom[^"]*source/);
    const paths = html.match(/<path[^>]*angular-flow__edge-path[^>]*>/g) ?? [];
    expect(paths).toHaveLength(1);
    expect(paths[0]).toMatch(/ d="M ?50,40 ?L ?50,100"/);
  });
});
