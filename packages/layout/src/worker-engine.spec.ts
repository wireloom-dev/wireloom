import type { LayoutEngine, LayoutGraph, LayoutResult } from './layout-engine';
import { layoutGraph } from './graphs.test-d';
import { serveLayout, workerEngine, type LayoutPort } from './worker-engine';

type Listener = (event: MessageEvent<unknown>) => void;

/** A worker without a thread: what is posted arrives as a copy, one microtask later, until it is terminated. */
class FakeWorker {
  static readonly made: FakeWorker[] = [];
  terminated = false;
  private readonly outside = new Map<string, Listener[]>();
  private readonly inside: Listener[] = [];

  constructor(engine: LayoutEngine) {
    FakeWorker.made.push(this);
    const port: LayoutPort = {
      postMessage: (message) => {
        if (!this.terminated) this.tell('message', { data: structuredClone(message) });
      },
      addEventListener: (_, listener) => this.inside.push(listener),
    };
    serveLayout(engine, port);
  }
  tell(type: string, event: object) {
    for (const listener of this.outside.get(type) ?? []) listener(event as MessageEvent);
  }
  addEventListener(type: string, listener: Listener) {
    this.outside.set(type, [...(this.outside.get(type) ?? []), listener]);
  }
  postMessage(message: unknown) {
    const data = structuredClone(message);
    void Promise.resolve().then(() => {
      if (!this.terminated) for (const listener of this.inside) listener({ data } as MessageEvent);
    });
  }
  terminate() {
    this.terminated = true;
  }
}

const row: LayoutEngine = {
  layout: ({ nodes }) => ({ positions: nodes.map(({ id }, index) => ({ id, x: index * 200, y: 0 })) }),
};
const never: LayoutEngine = { layout: () => new Promise<LayoutResult>(() => undefined) };
const graph: LayoutGraph = layoutGraph(['a', 'b'], [['a', 'b']]);
const inWorker = (engine: LayoutEngine) => workerEngine(() => new FakeWorker(engine) as unknown as Worker);

describe('workerEngine', () => {
  beforeEach(() => {
    FakeWorker.made.length = 0;
  });

  it('starts one worker with the first layout and keeps it', async () => {
    const engine = inWorker(row);
    expect(FakeWorker.made).toHaveLength(0);
    const { signal } = new AbortController();
    const [one, two] = await Promise.all([engine.layout(graph, signal), engine.layout(graph, signal)]);
    expect(one).toEqual(row.layout(graph, signal));
    expect(two).toEqual(one);
    await engine.layout(graph, signal);
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('ends the worker with the last layout that is taken back, and starts another when it is needed', () => {
    const engine = inWorker(never);
    const one = new AbortController();
    const two = new AbortController();
    void engine.layout(graph, one.signal);
    void engine.layout(graph, two.signal);
    one.abort();
    expect(FakeWorker.made[0]?.terminated).toBe(false);
    engine.release?.();
    expect(FakeWorker.made[0]?.terminated).toBe(false);
    two.abort();
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    void engine.layout(graph, new AbortController().signal);
    expect(FakeWorker.made).toHaveLength(2);
  });

  it('leaves the worker alone when a layout is taken back that has its answer', async () => {
    const engine = inWorker(row);
    const done = new AbortController();
    await engine.layout(graph, done.signal);
    done.abort();
    expect(FakeWorker.made[0]?.terminated).toBe(false);
    engine.release?.();
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    engine.release?.();
  });

  it.each([
    [new Error('no such node'), 'no such node'],
    ['text', 'text'],
  ])('rejects with what the engine throws in the worker: %s', async (thrown, message) => {
    const engine = inWorker({
      layout: () => {
        throw thrown as Error;
      },
    });
    await expect(engine.layout(graph, new AbortController().signal)).rejects.toThrow(message);
    expect(FakeWorker.made[0]?.terminated).toBe(false);
  });

  it.each([
    ['SyntaxError: x', 'SyntaxError: x'],
    ['', 'The layout worker did not start.'],
  ])('rejects everything that waits when the worker breaks: "%s"', async (message, expected) => {
    const engine = inWorker(never);
    const { signal } = new AbortController();
    const both = [engine.layout(graph, signal), engine.layout(graph, signal)];
    FakeWorker.made[0]?.tell('error', { message });
    for (const one of both) await expect(one).rejects.toThrow(expected);
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    void engine.layout(graph, signal);
    expect(FakeWorker.made).toHaveLength(2);
  });
});
