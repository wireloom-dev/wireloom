// Moving one end of an edge without a browser. What it shares with a new connection is in `connection.spec.ts`.
import { InjectionToken, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Connection, Edge, HandleType } from '@wireloom/kernel';
import { provideWireloom, withGuards, withIdFactory } from '../config';
import { EdgesState } from '../contracts';
import { paneTarget, targetOf } from '../testing-internal';
import type { FlowTarget } from '../types';
import { at, createConnectFlow, onHandle, source, target } from './connect-harness.test-d';

type Setup = NonNullable<Parameters<typeof createConnectFlow>[0]>;

const old: Edge = { id: 'old', source: 'a', target: 'b', label: 'mine', selected: true };
const other: Edge = { id: 'other', source: 'b', target: 'c' };
const ac: Connection = { source: 'a', sourceHandle: null, target: 'c', targetHandle: null };

const onAnchor = (type: HandleType, more: object = {}): FlowTarget =>
  targetOf({ kind: 'reconnect-anchor', edgeId: 'old', type, ...more });

const create = (setup: Setup = {}) => createConnectFlow({ edges: [old, other], ...setup });

/** Drags an end of the edge `old` onto something, by default its target to the target handle of `c`. */
function move(
  { driver }: ReturnType<typeof create>,
  end: HandleType = 'target',
  to = target(400, 0),
  onto = onHandle('c', 'target'),
): void {
  driver.down(end === 'target' ? target(200, 200) : source(0, 0), onAnchor(end));
  driver.move(at(300, 150), paneTarget);
  driver.move(to, onto);
  driver.up();
}

describe('dragging an anchor', () => {
  it('to another handle moves that end, in one transaction, and then says so', () => {
    const flow = create();
    flow.events.on('reconnect', () => {
      expect(flow.connected()).toEqual(['b>c', 'a>c']);
    });
    move(flow);
    expect(flow.own.edges()).toEqual([other, { ...old, ...ac, id: 'xy-edge__a-c' }]);
    expect(flow.committed).toHaveLength(1);
    expect(flow.committed[0]?.meta).toMatchObject({ origin: 'user', label: 'reconnect' });
    expect(flow.last('reconnect')).toEqual({ oldEdge: old, newConnection: ac });
    expect(flow.names()).toEqual(['reconnectStart', 'connectStart', 'reconnect', 'connectEnd', 'reconnectEnd']);
  });

  it('shows the line from the end that stays', () => {
    const flow = create();
    flow.driver.down(source(0, 0), onAnchor('source'));
    flow.driver.move(at(300, 150), paneTarget);
    expect(flow.state.connection()).toMatchObject({
      inProgress: true,
      from: target(200, 200),
      fromHandle: { nodeId: 'b', type: 'target' },
      to: at(300, 150),
    });
    flow.driver.move(source(400, 0), onHandle('c', 'source'));
    flow.driver.up();
    expect(flow.connected()).toEqual(['b>c', 'c>b']);
  });

  it('is told with the edge as it was and the end that stays', () => {
    const flow = create();
    move(flow);
    expect(flow.last('reconnectStart')).toEqual({
      event: expect.any(MouseEvent) as unknown,
      edge: old,
      handleType: 'source',
    });
    expect(flow.last('reconnectEnd')).toEqual({
      event: expect.any(MouseEvent) as unknown,
      edge: old,
      handleType: 'source',
      connectionState: expect.objectContaining({ isValid: true }) as unknown,
    });
  });

  it('to the pane leaves the edge as it is, and says how it ended', () => {
    const flow = create();
    move(flow, 'target', at(600, 400), paneTarget);
    expect(flow.own.edges()).toEqual([old, other]);
    expect(flow.committed).toEqual([]);
    expect(flow.last('reconnectEnd')).toMatchObject({
      edge: old,
      handleType: 'source',
      connectionState: { isValid: null, toHandle: null, pointer: at(600, 400), fromHandle: { nodeId: 'a' } },
    });
    expect(flow.names()).toEqual(['reconnectStart', 'connectStart', 'connectEnd', 'reconnectEnd']);
    expect(flow.state.connection().inProgress).toBe(false);
  });

  it('that is given up leaves the edge as it is', () => {
    const flow = create();
    flow.driver.down(target(200, 200), onAnchor('target'));
    flow.driver.move(target(400, 0), onHandle('c', 'target'));
    void flow.commands.execute('connection.cancel');
    flow.driver.up();
    expect(flow.last('reconnectEnd')).toMatchObject({ event: null, edge: old });
    expect(flow.own.edges()).toEqual([old, other]);
  });

  it('takes the primary button, and more than a click', () => {
    const flow = create();
    flow.driver.down(target(200, 200), onAnchor('target'), { button: 2 });
    flow.driver.move(target(400, 0), onHandle('c', 'target'));
    flow.driver.up(undefined, { button: 2 });
    flow.driver.down(target(200, 200), onAnchor('target'));
    flow.driver.up();
    expect(flow.names()).toEqual([]);
  });

  it('begins after connectionDragThreshold, or after the distance of the anchor', () => {
    const flow = create({ options: { connectionDragThreshold: 10 } });
    const starts = (distance: number, more?: object): boolean => {
      flow.driver.down(at(0, 0), onAnchor('target', more));
      flow.driver.move(at(distance, 0), paneTarget);
      flow.driver.up();
      return flow.names().length > 0;
    };
    expect([starts(10), starts(11)]).toEqual([false, true]);
    expect([starts(3, { dragThreshold: 3 }), starts(4, { dragThreshold: 3 })]).toEqual([false, true]);
    expect(starts(0, { dragThreshold: 0 })).toBe(true);
    expect(starts(10, { dragThreshold: undefined })).toBe(false);
  });

  it('goes by the edge, and an anchor of an edge that is gone does nothing', () => {
    const starts = (edge: Partial<Edge>, end: HandleType): boolean => {
      const flow = create({ edges: [{ ...old, ...edge }] });
      move(flow, end, at(600, 400), paneTarget);
      return flow.names().length > 0;
    };
    expect([starts({}, 'source'), starts({ reconnectable: true }, 'source')]).toEqual([true, true]);
    expect([starts({ reconnectable: 'source' }, 'source'), starts({ reconnectable: 'source' }, 'target')]).toEqual([
      true,
      false,
    ]);
    expect([starts({ reconnectable: false }, 'source'), starts({ id: 'gone' }, 'source')]).toEqual([false, false]);
  });

  it('snaps to the closest handle, and pans at the side, as for a new connection', () => {
    const flow = create();
    flow.driver.down(target(200, 200), onAnchor('target'));
    const c = target(400, 0);
    flow.driver.move(at(c.x + 15, c.y), paneTarget);
    expect(flow.state.connection()).toMatchObject({ isValid: true, to: c });
    flow.driver.move(at(795, 500), paneTarget);
    flow.clock.tick();
    TestBed.tick();
    expect(flow.viewport.viewport().x).toBeLessThan(0);
    flow.driver.up();
    expect(flow.clock.scheduled).toBe(0);
  });

  it('asks canConnect', () => {
    const asked: string[] = [];
    const flow = create({
      options: { isValidConnection: ({ source, target }: Edge | Connection) => asked.push(`${source}>${target}`) < 0 },
    });
    move(flow);
    expect(asked).toContain('a>c');
    expect(flow.connected()).toEqual(['a>b', 'b>c']);
    expect(flow.last('reconnectEnd')).toMatchObject({ connectionState: { isValid: false } });
  });
});

describe('beforeReconnect', () => {
  const made: Edge = { id: 'made', source: 'a', target: 'c', label: 'by the guard' };

  it('sees the new and the old edge, in the injection context of the flow, and may accept', () => {
    const NAME = new InjectionToken('name', { factory: () => 'injected' });
    const seen: unknown[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideWireloom(withGuards({ beforeReconnect: (...edges) => seen.push(...edges, inject(NAME)) > 0 })),
      ],
    });
    const flow = create();
    move(flow);
    expect(seen).toEqual([{ ...old, ...ac, id: 'xy-edge__a-c' }, old, 'injected']);
    expect(flow.connected()).toEqual(['b>c', 'a>c']);
  });

  it('may give another edge, which is used and told in full', () => {
    const flow = create({ options: { beforeReconnect: () => made } });
    move(flow);
    expect(flow.own.edges()).toEqual([other, made]);
    expect(flow.last('reconnect')).toEqual({ oldEdge: old, newConnection: { ...ac, ...made } });
  });

  it.each([null, false, undefined])('may refuse with %s, and the reconnect still ends', (answer) => {
    const flow = create({ options: { beforeReconnect: () => answer } });
    move(flow);
    expect(flow.own.edges()).toEqual([old, other]);
    expect(flow.names()).toEqual(['reconnectStart', 'connectStart', 'connectEnd', 'reconnectEnd']);
  });

  it('may take its time; an answer for an edge that is gone by then does nothing', async () => {
    let answer: (edge: Edge) => void = () => undefined;
    const beforeReconnect = () => new Promise<Edge>((resolve) => (answer = resolve));
    const flow = create({ options: { beforeReconnect } });
    move(flow);
    expect([flow.connected(), flow.names().includes('reconnect')]).toEqual([['a>b', 'b>c'], false]);
    answer(made);
    await vi.waitFor(() => {
      expect([flow.connected(), flow.names()]).toEqual([['b>c', 'a>c'], ['reconnect']]);
    });
    const late = create({ options: { beforeReconnect } });
    move(late);
    late.own.edges.set([other]);
    late.names();
    answer(made);
    await Promise.resolve();
    await Promise.resolve();
    expect([late.connected(), late.names()]).toEqual([['b>c'], []]);
  });
});

describe('the edge that was moved', () => {
  it('is only announced where the flow may not write', () => {
    const controlled = create({ options: { controlled: true } });
    const declared = create({ bound: false });
    const written: Edge[] = [];
    declared.injector.get(EdgesState).attach({ read: signal(old), write: (edge) => written.push(edge) });
    for (const flow of [controlled, declared]) {
      move(flow);
      expect([flow.own.edges(), flow.committed]).toEqual([[old, other], []]);
      expect(flow.last('reconnect')).toEqual({ oldEdge: old, newConnection: ac });
    }
    expect(written).toEqual([]);
  });

  it('gets its id from withIdFactory()', () => {
    TestBed.configureTestingModule({ providers: [provideWireloom(withIdFactory((kind) => `${kind}-1`))] });
    const flow = create();
    move(flow);
    expect(flow.own.edges().map(({ id }) => id)).toEqual(['other', 'edge-1']);
  });

  it('keeps its id when another edge has the new one', () => {
    const taken: Edge = { id: 'xy-edge__a-c', source: 'a', target: 'c' };
    const flow = create({ edges: [old, taken] });
    move(flow);
    expect(flow.own.edges()).toEqual([taken, { ...old, ...ac }]);
  });

  it('has none of the default options written into it, and is the old one with its old id after undoing', () => {
    const flow = create({ options: { defaultEdgeOptions: { animated: true } } });
    move(flow);
    expect(flow.own.edges()[1]).toEqual({ ...old, ...ac, id: 'xy-edge__a-c' });
    const [made] = flow.committed;
    if (!made) throw new Error('There is no transaction.');
    flow.transactions.commit(made.inverse, { origin: 'history' });
    expect(flow.own.edges()).toEqual([old, other]);
  });
});
