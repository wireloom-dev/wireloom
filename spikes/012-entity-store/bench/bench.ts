// One cell of the benchmark, in its own process: `node --expose-gc bench.mjs <design> <size>`.
import { ArraySignalStore, VersionSignalStore } from '../store/alternatives';
import { graph } from '../store/graph';
import type { EntityStore, Move, Node } from '../store/model';
import { SignalPerEntityStore } from '../store/signal-per-entity';
import { Transactions, type Guard, type Interceptor } from '../store/transactions';
import { Views } from '../store/views';

const designs: Record<string, () => EntityStore> = {
  a: () => new SignalPerEntityStore(),
  b: () => new ArraySignalStore(),
  c: () => new VersionSignalStore(),
};
const [design = 'a', sizeArgument = '1000'] = process.argv.slice(2);
const size = Number(sizeArgument);
const create = designs[design] as () => EntityStore;
const { nodes, edges } = graph(size);

function heap(): number {
  for (let i = 0; i < 4; i++) globalThis.gc?.();
  return process.memoryUsage().heapUsed;
}

function time(run: () => void): number {
  const from = performance.now();
  run();
  return performance.now() - from;
}

/** Median of `frames` calls after a warm-up. */
function median(run: (frame: number) => void, frames: number): number {
  for (let i = 0; i < 20; i++) run(-i - 1);
  const times: number[] = [];
  for (let i = 0; i < frames; i++) times.push(time(() => run(i)));
  times.sort((x, y) => x - y);
  return times[Math.floor(frames / 2)] ?? 0;
}

function render(store: EntityStore, count = size): Views {
  const views = new Views();
  for (let i = 0; i < count; i++) {
    views.node(store, `n${String(i)}`);
    if (i > 0) views.edge(store, `e${String(i)}`);
  }
  return views;
}

const result: Record<string, number> = {};
const frames = size >= 50_000 ? 60 : 200;

/** A drag: `count` nodes from `from`, a new position every frame. */
function drag(store: EntityStore, views: Views, from: number, count: number): number {
  return median((frame) => {
    const moves: Move[] = [];
    for (let i = 0; i < count; i++) moves.push([`n${String(from + i)}`, { x: frame, y: i }]);
    store.move(moves);
    views.flush();
  }, frames);
}

// Memory: the application's array and objects exist before, so only what the library adds is counted.
{
  const before = heap();
  const store = create();
  store.setNodes(nodes);
  store.setEdges(edges);
  // Design (b) builds its lookup maps on first read.
  store.node('n1');
  store.endpoints('e1');
  result['loadedBytes'] = (heap() - before) / size;
  const views = render(store);
  result['liveBytes'] = (heap() - before) / size;
  views.destroy();
  store.clear();
}
// The same watchers reading nothing from a store: what the harness itself weighs.
{
  const before = heap();
  const none = { node: () => undefined, geometry: () => undefined, endpoints: () => undefined };
  const views = render(none as unknown as EntityStore);
  result['watcherBytes'] = (heap() - before) / size;
  views.destroy();
}

{
  heap();
  const store = create();
  let views = new Views();
  result['load'] = time(() => {
    store.setNodes(nodes);
    store.setEdges(edges);
    views = render(store);
  });
  const replacement = nodes.map((n) => ({ ...n, position: { x: n.position.x + 1, y: n.position.y } }));
  result['replace'] = time(() => {
    store.setNodes(replacement);
    views.flush();
  });

  const middle = Math.floor(size * 0.6);
  result['drag1'] = drag(store, views, middle, 1);
  result['drag100'] = drag(store, views, Math.min(middle, size - 100), 100);
  result['dragParent'] = drag(store, views, 0, 1);

  result['clear'] = time(() => {
    store.clear();
    views.flush();
  });
  views.destroy();
}

// Culled: 200 rendered. The parent's other children are neither rendered nor queried.
{
  const store = create();
  store.setNodes(nodes);
  store.setEdges(edges);
  const views = render(store, 200);
  result['culledDrag1'] = drag(store, views, 100, 1);
  result['culledDragParent'] = drag(store, views, 0, 1);
  views.destroy();
}

if (design === 'a') {
  const store = new SignalPerEntityStore();
  store.setNodes(nodes);
  store.setEdges(edges);
  const at = Math.floor(size * 0.6);
  const id = `n${String(at)}`;

  // The two-way write-back: rebuild the array after a frame, then let it come back as an input.
  result['writeBack'] = median((frame) => {
    store.move([[id, { x: frame, y: 0 }]]);
    store.snapshot();
  }, frames);
  const inputs = [0, 1].map((x) => {
    const copy: Node[] = store.snapshot().slice();
    copy[at] = { ...(copy[at] as Node), position: { x, y: 1 } };
    return copy;
  });
  result['reconcileOne'] = median((frame) => {
    store.setNodes(inputs[Math.abs(frame) % 2] as Node[]);
  }, frames);

  // The transaction path at pointer frequency: 2 guards, 2 interceptors, one subscriber, inverse.
  const guard: Guard = (changes) => changes.length > 0;
  const interceptor: Interceptor = (changes, next) => next(changes);
  let emitted = 0;
  const transactions = new Transactions(store, {
    guards: [guard, guard],
    interceptors: [interceptor, interceptor],
    emit: (changeset) => (emitted += changeset.changes.length),
  });
  for (const count of [1, 100]) {
    const live = transactions.live('user');
    result[`transaction${String(count)}`] = median((frame) => {
      const changes = [];
      for (let i = 0; i < count; i++) {
        changes.push({ type: 'position' as const, id: `n${String(at - i)}`, position: { x: frame, y: i } });
      }
      live.update(changes);
    }, frames);
    live.end();
    result[`direct${String(count)}`] = median((frame) => {
      const moves: Move[] = [];
      for (let i = 0; i < count; i++) moves.push([`n${String(at - i)}`, { x: frame, y: i }]);
      store.move(moves);
    }, frames);
  }
  result['emitted'] = emitted;
}

process.stdout.write(JSON.stringify(result));
