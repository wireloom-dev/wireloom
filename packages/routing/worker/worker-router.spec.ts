import { Position } from '@wireloom/kernel';
import { orthogonalRouter, type EdgeRouter, type RouteRequest } from '@wireloom/routing';
import { serveRouter, workerRouter, type RouterPort } from './public-api';

type Listener = (event: MessageEvent<unknown>) => void;

/** A worker without a thread: what is posted arrives as a copy, one microtask later, until it is terminated. */
class FakeWorker {
  static readonly made: FakeWorker[] = [];
  readonly posted: unknown[] = [];
  terminated = false;
  private readonly outside = new Map<string, Listener[]>();
  private readonly inside: Listener[] = [];

  constructor(router: EdgeRouter) {
    FakeWorker.made.push(this);
    const port: RouterPort = {
      postMessage: (message) => {
        if (!this.terminated) this.tell('message', { data: structuredClone(message) });
      },
      addEventListener: (_, listener) => this.inside.push(listener),
    };
    serveRouter(router, port);
  }
  tell(type: string, event: object) {
    for (const listener of this.outside.get(type) ?? []) listener(event as MessageEvent);
  }
  addEventListener(type: string, listener: Listener) {
    this.outside.set(type, [...(this.outside.get(type) ?? []), listener]);
  }
  postMessage(message: unknown) {
    const data = structuredClone(message);
    this.posted.push(data);
    void Promise.resolve().then(() => {
      if (!this.terminated) for (const listener of this.inside) listener({ data } as MessageEvent);
    });
  }
  terminate() {
    this.terminated = true;
  }
}

const request = (id: string): RouteRequest => ({
  id,
  source: 'a',
  target: 'b',
  sourceX: 0,
  sourceY: 0,
  sourcePosition: Position.Bottom,
  targetX: 100,
  targetY: 200,
  targetPosition: Position.Top,
  obstacles: [],
  area: { x: -200, y: -200, width: 500, height: 600 },
});
const never: EdgeRouter = { route: () => new Promise(() => undefined) };
const inWorker = (router: EdgeRouter) => workerRouter(() => new FakeWorker(router) as unknown as Worker);

describe('workerRouter', () => {
  beforeEach(() => {
    FakeWorker.made.length = 0;
  });

  it('says that it is one, and starts a worker with the first edge only', async () => {
    const router = inWorker(orthogonalRouter());
    expect(router.worker).toBe(true);
    expect(FakeWorker.made).toHaveLength(0);
    expect(await router.route(request('e'))).toEqual(orthogonalRouter().route(request('e')));
    await router.route(request('f'));
    expect(FakeWorker.made).toHaveLength(1);
  });

  it('sends the edges of one moment in one message', async () => {
    const router = inWorker(orthogonalRouter());
    await Promise.all(['e', 'f', 'g'].map(async (id) => router.route(request(id))));
    expect(FakeWorker.made[0]?.posted).toHaveLength(1);
  });

  it('answers searches of different sizes that come together as the router alone does', async () => {
    // A row of nodes between the ends, which the edge has to go around.
    const requests = [1, 9, 2, 6, 3].map((count) => ({
      ...request(String(count)),
      obstacles: Array.from({ length: count }, (_, index) => ({
        id: `o${String(index)}`,
        x: (index - count / 2) * 30 + 50,
        y: 80,
        width: 30,
        height: 40,
      })),
    }));
    const router = inWorker(orthogonalRouter());
    const answers = await Promise.all(requests.map(async (one) => router.route(one)));
    expect(answers).toEqual(requests.map((one) => orthogonalRouter().route(one)));
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBeGreaterThan(2);
  });

  it('hands on that there is no way, and an error with its message', async () => {
    const router = inWorker({
      route: ({ id }) => {
        if (id === 'none') return null;
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- a router of an application may do this
        throw id === 'text' ? 'only text' : new Error('no way');
      },
    });
    const [none, text, error] = await Promise.allSettled(
      ['none', 'text', 'error'].map(async (id) => router.route(request(id))),
    );
    expect(none).toEqual({ status: 'fulfilled', value: null });
    expect(text).toMatchObject({ reason: new Error('only text') });
    expect(error).toMatchObject({ reason: new Error('no way') });
  });

  it('fails every open question when the worker does, and starts another one for the next', async () => {
    const router = inWorker(never);
    const open = Promise.resolve(router.route(request('e')));
    const failed = expect(open).rejects.toThrow('gone');
    await Promise.resolve();
    FakeWorker.made[0]?.tell('error', { message: 'gone' });
    await failed;
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    const next = expect(Promise.resolve(router.route(request('f')))).rejects.toThrow('did not start');
    await Promise.resolve();
    FakeWorker.made[1]?.tell('error', { message: '' });
    await next;
  });

  it('fails when the worker cannot be made', async () => {
    const router = workerRouter(() => {
      throw new Error('no workers here');
    });
    await expect(router.route(request('e'))).rejects.toThrow('no workers here');
  });

  it('ends the worker when it is released, after the open questions', async () => {
    const router = inWorker(orthogonalRouter());
    router.release?.();
    await router.route(request('e'));
    router.release?.();
    expect(FakeWorker.made[0]?.terminated).toBe(true);
    const last = router.route(request('f'));
    router.release?.();
    await last;
    expect(FakeWorker.made).toHaveLength(2);
    expect(FakeWorker.made[1]?.terminated).toBe(true);
  });
});
