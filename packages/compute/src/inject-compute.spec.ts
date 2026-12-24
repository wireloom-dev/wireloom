import { EnvironmentInjector, InjectionToken, PLATFORM_ID, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { graphOf } from './graphs.test-d';
import { injectCompute, type Compute, type ComputeOptions } from './inject-compute';
import type { ComputePort } from './messages';
import { serveCompute } from './serve-compute';

type Listener = (event: MessageEvent<unknown>) => void;

/** A worker without a thread: what is posted arrives as a copy, one microtask later, until it is terminated. */
class FakeWorker {
  static readonly made: FakeWorker[] = [];
  readonly posted: unknown[] = [];
  terminated = false;
  private readonly outside = new Map<string, Listener[]>();
  private readonly inside: Listener[] = [];

  constructor(serve: (port: ComputePort) => void = serveCompute) {
    FakeWorker.made.push(this);
    serve({
      postMessage: (message, options) => {
        const data: unknown = structuredClone(message, options);
        if (!this.terminated) this.tell('message', { data });
      },
      addEventListener: (_, listener) => this.inside.push(listener),
    });
  }
  tell(type: string, event: object) {
    for (const listener of this.outside.get(type) ?? []) listener(event as MessageEvent);
  }
  addEventListener(type: string, listener: Listener) {
    this.outside.set(type, [...(this.outside.get(type) ?? []), listener]);
  }
  postMessage(message: unknown, options: StructuredSerializeOptions) {
    const data: unknown = structuredClone(message, options);
    this.posted.push(data);
    void Promise.resolve().then(() => {
      if (!this.terminated) for (const listener of this.inside) listener({ data } as MessageEvent);
    });
  }
  terminate() {
    this.terminated = true;
  }
}
const worker = (serve?: (port: ComputePort) => void) => () => new FakeWorker(serve) as unknown as Worker;
/** A worker that computes for ever. */
const busy = worker(() => undefined);

const COMPUTE = new InjectionToken<Compute>('the caller');
/** A caller of `injectCompute()` that can be destroyed. */
function start(options?: ComputeOptions, platform = 'browser') {
  const injector = createEnvironmentInjector(
    [
      { provide: PLATFORM_ID, useValue: platform },
      { provide: COMPUTE, useFactory: () => injectCompute(options) },
    ],
    TestBed.inject(EnvironmentInjector),
  );
  return { compute: injector.get(COMPUTE), injector };
}

beforeEach(() => {
  FakeWorker.made.length = 0;
});

describe('injectCompute', () => {
  it('starts one worker, with the first task, and says what it has computed in', async () => {
    const { compute } = start({ worker: worker() });
    expect(FakeWorker.made).toHaveLength(0);
    expect(compute.backend()).toBeUndefined();
    const { positions } = await compute.forceLayout(graphOf(20));
    expect(positions.map(({ id }) => id)).toEqual(graphOf(20).nodes.map(({ id }) => id));
    expect(compute.backend()).toBe('wasm');
    await compute.forceLayout(graphOf(5));
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('gives each of two callers at once the answer to their own graph', async () => {
    const { compute } = start({ worker: worker() });
    const { compute: page } = start();
    const [large, small] = await Promise.all([compute.forceLayout(graphOf(60)), compute.forceLayout(graphOf(9))]);
    expect(large).toEqual(await page.forceLayout(graphOf(60)));
    expect(small).toEqual(await page.forceLayout(graphOf(9)));
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('computes in the page without a worker', async () => {
    const { compute } = start();
    expect((await compute.forceLayout(graphOf(20))).positions).toHaveLength(20);
    expect(FakeWorker.made).toHaveLength(0);
  });

  it('leaves the graph of the caller as it is', async () => {
    const { compute } = start({ worker: worker() });
    const graph = graphOf(20);
    await compute.forceLayout(graph);
    expect(graph).toEqual(graphOf(20));
  });

  it('does nothing on the server, and starts no worker', async () => {
    const { compute } = start({ worker: worker() }, 'server');
    const graph = { nodes: [{ id: 'a', x: 3, y: 4, width: 10, height: 10 }], edges: [] };
    expect(await compute.forceLayout(graph)).toEqual({ positions: [{ id: 'a', x: 3, y: 4 }] });
    expect(FakeWorker.made).toHaveLength(0);
    expect(compute.backend()).toBeUndefined();
  });
});

describe('a worker that fails', () => {
  it('fails everybody who waits, and the next task gets a new one', async () => {
    let serve: ((port: ComputePort) => void) | undefined = () => undefined;
    const { compute } = start({ worker: () => worker(serve)() });
    const open = [compute.forceLayout(graphOf(5)), compute.forceLayout(graphOf(6))];
    const failed = Promise.allSettled(open);
    FakeWorker.made[0]?.tell('error', { message: 'out of memory' });
    expect(await failed).toMatchObject([
      { reason: new Error('out of memory') },
      { reason: new Error('out of memory') },
    ]);
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    serve = undefined;
    expect((await compute.forceLayout(graphOf(5))).positions).toHaveLength(5);
    expect(FakeWorker.made).toHaveLength(2);
  });

  it('is reported when its script cannot be loaded, which comes without a message', async () => {
    const { compute } = start({ worker: busy });
    const failed = expect(compute.forceLayout(graphOf(5))).rejects.toThrow('did not start');
    FakeWorker.made[0]?.tell('error', {});
    await failed;
  });

  it('is reported when it cannot be made', async () => {
    const { compute } = start({
      worker: () => {
        throw new Error('no workers here');
      },
    });
    await expect(compute.forceLayout(graphOf(5))).rejects.toThrow('no workers here');
  });

  it('hands on an error of the kernels', async () => {
    const { compute } = start({
      worker: worker((port) => {
        port.addEventListener('message', ({ data }) => {
          port.postMessage({ id: (data as { id: number }).id, error: 'a chunk is missing' });
        });
      }),
    });
    await expect(compute.forceLayout(graphOf(5))).rejects.toThrow('a chunk is missing');
  });

  it('answers with the error of a task it cannot run', async () => {
    const answers: unknown[] = [];
    let ask: Listener | undefined;
    serveCompute({
      postMessage: (message) => answers.push(message),
      addEventListener: (_, listener) => (ask = listener),
    });
    ask?.({ data: { id: 7, force: null } } as MessageEvent);
    await vi.waitFor(() => {
      expect(answers).toEqual([{ id: 7, error: expect.any(String) as string }]);
    });
  });
});

describe('a task nobody waits for', () => {
  it('ends the worker when the caller takes it back', async () => {
    const { compute } = start({ worker: busy });
    const taken = new AbortController();
    const open = expect(compute.forceLayout(graphOf(5), taken.signal)).rejects.toThrow('enough');
    taken.abort(new Error('enough'));
    await open;
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    await expect(compute.forceLayout(graphOf(5), taken.signal)).rejects.toThrow('enough');
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('lets the worker go on when somebody else still waits', async () => {
    const { compute } = start({ worker: worker() });
    const taken = new AbortController();
    const first = expect(compute.forceLayout(graphOf(5), taken.signal)).rejects.toThrow('enough');
    const second = compute.forceLayout(graphOf(6));
    taken.abort(new Error('enough'));
    await first;
    expect((await second).positions).toHaveLength(6);
    expect(FakeWorker.made[0]?.terminated).toBe(false);
  });

  it.each([
    ['in a worker', { worker: busy }],
    ['in the page', {}],
  ])('rejects %s when the caller is destroyed, and takes no new one', async (_, options) => {
    const { compute, injector } = start(options);
    const open = expect(compute.forceLayout(graphOf(5))).rejects.toMatchObject({ name: 'AbortError' });
    injector.destroy();
    await open;
    expect(FakeWorker.made.every(({ terminated }) => terminated)).toBe(true);
    const count = FakeWorker.made.length;
    await expect(compute.forceLayout(graphOf(5))).rejects.toMatchObject({ name: 'AbortError' });
    expect(FakeWorker.made).toHaveLength(count);
  });

  it('ends an idle worker with its caller', async () => {
    const { compute, injector } = start({ worker: worker() });
    await compute.forceLayout(graphOf(5));
    injector.destroy();
    expect(FakeWorker.made[0]?.terminated).toBe(true);
  });
});
