import { Component, Directive, inject, input, signal, viewChild, type Signal } from '@angular/core';
import {
  initialConnection,
  type ConnectionState as ConnectionValue,
  type HandleRef,
  type HandleType,
  type IsValidConnection,
  type Node,
  type Position,
} from '@wireloom/kernel';
import { ConnectionState, EdgesState, ElementRegistry, FlowMeasurer, HandleRegistry, NodesState } from '../contracts';
import { WlFlow } from '../flow';
import { WlNodeView } from '../node';
import { ShownNodes, change } from '../node/shown-nodes.test-d';
import { provideFake, render, renderOnServer, testNode } from '../testing-internal';
import { FLOW_OVERRIDES, NODE_ID } from '../tokens';
import type { FlowErrorEvent } from '../types';
import { WlHandle } from './index';

/** Reads the services of the flow it is in. */
@Component({ selector: 'app-probe', template: '' })
class Probe {
  readonly handles = inject(HandleRegistry);
  readonly elements = inject(ElementRegistry);
}

@Component({
  imports: [Probe, ShownNodes, WlFlow, WlHandle, WlNodeView],
  template: `
    <div wlFlow [connectionMode]="mode()" [(appNodes)]="nodes">
      <app-probe />
      <section wlNodeView id="a">
        @if (shown()) {
          <b
            wlHandle
            #one="wlHandle"
            [type]="type()"
            [position]="position()"
            [id]="id()"
            [connectable]="connectable()"
            [connectableEnd]="end()"
            [isValidConnection]="check()"
          ></b>
        }
      </section>
      <section wlNodeView id="b"><i wlHandle #two="wlHandle" type="target" connectableStart="false"></i></section>
    </div>
  `,
})
class Page {
  readonly nodes = signal<readonly Node[]>([testNode('a', 0, 0), testNode('b', 200, 0)]);
  readonly mode = signal<'strict' | 'loose'>('strict');
  readonly shown = signal(true);
  readonly type = signal<HandleType>('source');
  readonly position = signal<Position>('right');
  readonly id = signal<string | null | undefined>('out');
  readonly connectable = signal(true);
  readonly end = signal(true);
  readonly check = signal<IsValidConnection | undefined>(undefined);
  readonly probe = viewChild.required(Probe);
  readonly one = viewChild.required<WlHandle>('one');
  readonly two = viewChild.required<WlHandle>('two');
}

async function page() {
  const asked: string[] = [];
  const connection = signal<ConnectionValue>(initialConnection);
  const clickStart = signal<HandleRef | null>(null);
  const rendered = await render(Page, [
    {
      provide: FLOW_OVERRIDES,
      useValue: [
        provideFake(FlowMeasurer, {
          observeContainer: () => () => undefined,
          observeNode: () => () => undefined,
          request: (ids) => asked.push(`request ${String(ids)}`),
          flush: () => asked.push('flush'),
        }),
        provideFake(ConnectionState, { connection, ends: connection, clickStart }),
      ],
    },
  ]);
  const { handles, elements } = rendered.component.probe();
  return { ...rendered, handles, elements, connection, clickStart, take: () => asked.splice(0) };
}

/** The connection from the source of `a`, over the handle of `b` or over nothing. */
function connecting(over: boolean, isValid: boolean | null, x = 0): ConnectionValue {
  const node = { id: 'a', position: { x: 0, y: 0 }, data: {} };
  const internal = {
    ...node,
    measured: {},
    internals: { positionAbsolute: node.position, z: 0, userNode: node },
  } as unknown as Extract<ConnectionValue, { inProgress: true }>['fromNode'];
  const bounds = { x: 0, y: 0, width: 1, height: 1 };
  return {
    inProgress: true,
    isValid,
    from: { x: 0, y: 0 },
    fromHandle: { ...bounds, nodeId: 'a', id: 'out', type: 'source', position: 'right' },
    fromPosition: 'right',
    fromNode: internal,
    to: { x, y: 0 },
    toHandle: over ? { ...bounds, nodeId: 'b', id: null, type: 'target', position: 'left' } : null,
    toPosition: 'left',
    toNode: null,
    pointer: { x, y: 0 },
  };
}

const on = (handle: Signal<object>) => Object.entries(handle()).flatMap(([name, value]) => (value ? [name] : []));

describe('wlHandle', () => {
  it('registers what it is and what it allows, on any element', async () => {
    const { component, element, fixture, handles } = await page();
    const out = handles.handle({ nodeId: 'a', handleId: 'out', type: 'source' });
    expect(out?.element).toBe(element('b'));
    const facts = () => [
      out?.position(),
      out?.connectable(),
      out?.connectableStart(),
      out?.connectableEnd(),
      out?.isValidConnection(),
    ];
    expect(facts()).toEqual(['right', true, true, true, undefined]);
    const check = () => false;
    component.position.set('left');
    component.connectable.set(false);
    component.end.set(false);
    component.check.set(check);
    await fixture.whenStable();
    expect(facts().slice(0, 4)).toEqual(['left', false, true, false]);
    expect(out?.isValidConnection()).toBe(check);
    const [other] = handles.handlesOf('b');
    expect([other?.type, other?.id, other?.position(), other?.connectableStart()]).toEqual([
      'target',
      null,
      'top',
      false,
    ]);
  });

  it('is the target of the pointer, with its node', async () => {
    const { component, element, elements, fixture } = await page();
    const [handle, node, root] = [element('b'), element('section'), element('[wlFlow]')];
    const target = () => elements.resolve([handle, node, root], root);
    expect(target()).toMatchObject({
      part: { kind: 'handle', nodeId: 'a', handleId: 'out', type: 'source' },
      nodeId: 'a',
      noDrag: true,
      noPan: true,
    });
    component.id.set('in');
    component.type.set('target');
    await fixture.whenStable();
    expect(target().part).toEqual({ kind: 'handle', nodeId: 'a', handleId: 'in', type: 'target' });
    component.shown.set(false);
    await fixture.whenStable();
    expect(target().part).toEqual({ kind: 'node', id: 'a' });
  });

  it('has only its own node measured when it comes, goes, or changes its id, its type or its side', async () => {
    const { component, fixture, handles, take } = await page();
    const ids = () => handles.handlesOf('a').map(({ type, id }) => `${type} ${String(id)}`);
    const after = async (write: () => void) => {
      take();
      write();
      await fixture.whenStable();
      return take();
    };
    expect(
      await after(() => {
        component.position.set('bottom');
      }),
    ).toEqual(['request a']);
    expect(
      await after(() => {
        component.connectable.set(false);
      }),
    ).toEqual([]);
    expect(
      await after(() => {
        component.nodes.update(change('a', { position: { x: 9, y: 9 } }));
      }),
    ).toEqual([]);
    expect(
      await after(() => {
        component.id.set('other');
      }),
    ).toEqual(['request a', 'request a', 'flush']);
    expect(ids()).toEqual(['source other']);
    expect(
      await after(() => {
        component.type.set('target');
      }),
    ).toEqual(['request a', 'request a', 'flush']);
    expect(ids()).toEqual(['target other']);
    expect(
      await after(() => {
        component.shown.set(false);
      }),
    ).toEqual(['request a', 'flush']);
    expect(ids()).toEqual([]);
    expect(
      await after(() => {
        component.shown.set(true);
      }),
    ).toEqual(['request a']);
    expect(ids()).toEqual(['target other']);
  });

  it('goes to another node with its element, and with a node id of the application', async () => {
    @Component({
      selector: 'app-own-node',
      providers: [{ provide: NODE_ID, useFactory: () => inject(OwnNode).name }],
      template: '',
    })
    class OwnNode {
      readonly name = input.required<string>();
    }
    @Component({
      imports: [OwnNode, Probe, WlFlow, WlHandle, WlNodeView],
      template: `
        <div wlFlow>
          <app-probe />
          <section wlNodeView [id]="id()"><b wlHandle type="source"></b></section>
          <app-own-node [name]="id() + '-own'"><b wlHandle type="target"></b></app-own-node>
        </div>
      `,
    })
    class Moving {
      readonly id = signal('a');
      readonly probe = viewChild.required(Probe);
    }
    const { component, fixture } = await render(Moving);
    const { handles } = component.probe();
    const found = () => ['a', 'b', 'a-own', 'b-own'].filter((id) => handles.handlesOf(id).length === 1);
    expect(found()).toEqual(['a', 'a-own']);
    component.id.set('b');
    await fixture.whenStable();
    expect(found()).toEqual(['b', 'b-own']);
  });

  it('takes an empty id for none, as upstream', async () => {
    const { component, fixture, handles } = await page();
    for (const id of ['', undefined, null]) {
      component.id.set('x');
      await fixture.whenStable();
      component.id.set(id);
      await fixture.whenStable();
      expect(component.one().id()).toBeNull();
      expect(handles.handlesOf('a').map((handle) => handle.id)).toEqual([null]);
    }
  });
});

describe('the connection of a handle', () => {
  it('follows the connection the user is making', async () => {
    const { component, connection, clickStart } = await page();
    const [one, two] = [component.one(), component.two()];
    const both = () => [on(one.connection), on(two.connection)];
    // The target does not start connections.
    expect(both()).toEqual([['connectionIndicator'], []]);
    connection.set(connecting(false, null));
    expect(both()).toEqual([['connectingFrom'], ['connectionIndicator']]);
    connection.set(connecting(true, false));
    expect(both()).toEqual([['connectingFrom'], ['connectingTo', 'connectionIndicator']]);
    connection.set(connecting(true, true));
    expect(both()).toEqual([['connectingFrom'], ['connectingTo', 'valid', 'connectionIndicator']]);
    connection.set(initialConnection);
    clickStart.set({ nodeId: 'a', handleId: 'out', type: 'source' });
    // The target starts no connection, but it can end this one (React Flow 13.1.0).
    expect(both()).toEqual([['clickConnecting', 'connectionIndicator'], ['connectionIndicator']]);
  });

  it('follows the mode of the flow and what the handle allows', async () => {
    const { component, connection, fixture } = await page();
    connection.set({ ...connecting(false, null), fromHandle: { ...bounds, nodeId: 'b', type: 'source' } } as never);
    expect(on(component.one().connection)).toEqual([]);
    component.mode.set('loose');
    await fixture.whenStable();
    expect(on(component.one().connection)).toEqual(['connectionIndicator']);
    component.end.set(false);
    await fixture.whenStable();
    expect(on(component.one().connection)).toEqual([]);
  });

  it('stays the same object while only the pointer moves', async () => {
    const { component, connection } = await page();
    connection.set(connecting(true, true, 1));
    const before = component.two().connection();
    connection.set(connecting(true, true, 2));
    expect(component.two().connection()).toBe(before);
  });
});

const bounds = { x: 0, y: 0, width: 1, height: 1, id: null, position: 'top' } as const;

describe('what is written to a handle', () => {
  const log: string[] = [];

  /** Writes the handle it is on. */
  @Directive({ selector: '[appWritten]' })
  class Written {
    constructor() {
      const handle = inject(WlHandle);
      const node = inject(NODE_ID, { optional: true });
      handle.alsoWrite((connection) => {
        const name = `${node?.() ?? 'no node'} ${handle.type()}`;
        log.push([name, ...on(signal(connection))].join(' '));
      });
    }
  }

  @Component({
    imports: [ShownNodes, WlFlow, WlHandle, WlNodeView, Written],
    template: `
      <div wlFlow [connectionMode]="mode()" [(appNodes)]="nodes">
        <section wlNodeView [id]="id()">
          <b wlHandle appWritten [type]="type()" [connectable]="connectable()"></b>
        </section>
        <section wlNodeView id="b"><i wlHandle appWritten></i></section>
        @if (lost()) {
          <u wlHandle appWritten></u>
        }
      </div>
    `,
  })
  class WrittenPage {
    readonly nodes = signal<readonly Node[]>(['a', 'b', 'c'].map((id) => testNode(id, 0, 0)));
    readonly mode = signal<'strict' | 'loose'>('strict');
    readonly id = signal('a');
    readonly type = signal<HandleType>('target');
    readonly connectable = signal(true);
    readonly lost = signal(false);
  }

  async function writtenPage() {
    log.splice(0);
    const clickStart = signal<HandleRef | null>(null);
    const connection = signal<ConnectionValue>(initialConnection);
    const rendered = await render(WrittenPage, [
      {
        provide: FLOW_OVERRIDES,
        useValue: [provideFake(ConnectionState, { connection, ends: connection, clickStart })],
      },
    ]);
    const after = async (write: () => void) => {
      log.splice(0);
      write();
      await rendered.fixture.whenStable();
      return log.splice(0);
    };
    return { ...rendered, after, clickStart, first: log.splice(0) };
  }

  it('is written once when it is made, with or without an input', async () => {
    const { first } = await writtenPage();
    expect(first).toEqual(['a target connectionIndicator', 'b source connectionIndicator']);
  });

  it('is written alone for an input of its own, and not for a node that moves', async () => {
    const { after, component } = await writtenPage();
    expect(
      await after(() => {
        component.type.set('source');
        component.connectable.set(false);
      }),
    ).toEqual(['a source']);
    expect(
      await after(() => {
        component.nodes.update(change('a', { position: { x: 9, y: 9 } }));
      }),
    ).toEqual([]);
  });

  it('is written with all others for the connection the user is making, also outside a node', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { after, clickStart, component } = await writtenPage();
    const lost = await after(() => {
      component.lost.set(true);
    });
    expect(lost).toEqual(['no node source connectionIndicator']);
    const clicked = await after(() => {
      clickStart.set({ nodeId: 'b', handleId: null, type: 'source' });
    });
    expect([...clicked].sort()).toEqual([
      'a target connectionIndicator',
      'b source clickConnecting connectionIndicator',
      'no node source connectionIndicator',
    ]);
    warn.mockRestore();
  });

  it('is written for another node, and no more once it has gone', async () => {
    const { after, clickStart, component, fixture } = await writtenPage();
    expect(
      await after(() => {
        component.id.set('c');
      }),
    ).toEqual(['c target connectionIndicator']);
    expect(
      await after(() => {
        clickStart.set({ nodeId: 'c', handleId: null, type: 'target' });
      }),
    ).toHaveLength(2);
    expect(
      await after(() => {
        fixture.destroy();
        clickStart.set(null);
      }),
    ).toEqual([]);
  });
});

describe('a handle outside a node', () => {
  @Component({
    imports: [WlFlow, WlHandle],
    template: `<div wlFlow (flowError)="errors.push($event)"><b wlHandle #handle="wlHandle"></b></div>`,
  })
  class Lost {
    readonly errors: FlowErrorEvent[] = [];
    readonly handle = viewChild.required<WlHandle>('handle');
  }

  it('reports the error of upstream and does nothing else', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { component } = await render(Lost);
    expect(component.errors).toEqual([{ code: '010', message: expect.stringContaining('No node id found') as string }]);
    expect(component.handle().connection().connectingFrom).toBe(false);
    warn.mockRestore();
  });
});

describe('handles on the server', () => {
  const seen: unknown[] = [];

  @Component({ selector: 'app-line', template: '{{ line() }}' })
  class Line {
    private readonly edges = inject(EdgesState);
    private readonly nodes = inject(NodesState);
    private readonly handles = inject(HandleRegistry);
    constructor() {
      this.edges
        .connectArray({
          value: signal([
            { id: 'declared', source: 'a', target: 'b' },
            { id: 'unknown', source: 'a', target: 'c' },
          ]),
          initial: signal(undefined),
          write: () => undefined,
        })
        .sync();
    }
    protected line(): string {
      seen.splice(0, seen.length, this.handles.handlesOf('a').length, this.nodes.handles('c'));
      return JSON.stringify([this.edges.endpoints('declared') ?? null, this.edges.endpoints('unknown') ?? null]);
    }
  }
  @Component({
    selector: 'app-server',
    imports: [Line, ShownNodes, WlFlow, WlHandle, WlNodeView],
    template: `
      <div wlFlow [(appNodes)]="nodes">
        @for (node of nodes(); track node.id) {
          <section wlNodeView [id]="node.id"><b wlHandle></b></section>
        }
        <app-line />
      </div>
    `,
  })
  class ServerPage {
    readonly nodes = signal<readonly Node[]>([
      testNode('a', 0, 0),
      testNode('b', 0, 100),
      { id: 'c', position: { x: 0, y: 0 }, data: {} },
    ]);
  }

  it('are registered, and the declared ones have edges', async () => {
    const html = await renderOnServer(ServerPage);
    const line = /<app-line[^>]*>([^<]*)</.exec(html)?.[1]?.replaceAll('&quot;', '"') ?? '';
    expect(JSON.parse(line)).toEqual([
      { sourceX: 50, sourceY: 40, targetX: 50, targetY: 100, sourcePosition: 'bottom', targetPosition: 'top' },
      null,
    ]);
    expect(seen).toEqual([1, undefined]);
  });
});
