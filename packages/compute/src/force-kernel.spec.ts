import { simulate, type ForceTask } from './force';
import { toForceTask, type ForceGraph } from './force-graph';
import { graphOf } from './graphs.test-d';

/** The same task for the kernel and for its fallback. */
const both = async (graph: ForceGraph) => {
  const { runForce } = await import('./force-kernel');
  const task = toForceTask(graph);
  const kernel = await runForce(task);
  const x = task.x.slice();
  const y = task.y.slice();
  simulate({ ...task, x, y });
  return { kernel, fallback: { x, y } };
};

/** The kernels in a page where something about WebAssembly is different. */
async function kernelsWith(webAssembly: unknown) {
  vi.resetModules();
  vi.stubGlobal('WebAssembly', webAssembly);
  return import('./force-kernel');
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('the force kernel and its fallback', () => {
  it.each([1, 2, 7, 8, 9, 33, 200, 1000])('give the same numbers to the last bit for %i nodes', async (count) => {
    const { kernel, fallback } = await both({ ...graphOf(count), steps: count > 200 ? 30 : 300 });
    expect(kernel.backend).toBe('wasm');
    expect(kernel.x).toEqual(fallback.x);
    expect(kernel.y).toEqual(fallback.y);
  });

  it('agree when the layout goes on from an earlier one, around fixed nodes, and with nodes on one place', async () => {
    const graph = graphOf(120);
    const nodes = graph.nodes.map((node, index) => ({
      ...node,
      x: 5000 + Math.floor(index / 3) * 40,
      y: -300,
      fixed: index % 10 === 0,
    }));
    const { kernel, fallback } = await both({ ...graph, nodes, incremental: true });
    expect(kernel.x).toEqual(fallback.x);
    expect(kernel.y).toEqual(fallback.y);
    expect(kernel.x.every(Number.isFinite)).toBe(true);
  });

  it.each([
    ['linked', [{ source: 'a', target: 'b' }]],
    ['not linked', []],
  ])('part two nodes on exactly the same place that are %s', async (_, edges) => {
    const nodes = ['a', 'b'].map((id) => ({ id, x: 0, y: 0, width: 100, height: 40 }));
    const { kernel, fallback } = await both({ nodes, edges, incremental: true });
    expect(kernel.x).toEqual(fallback.x);
    expect(Math.abs((kernel.x[0] ?? NaN) - (kernel.x[1] ?? NaN))).toBeGreaterThan(100);
  });

  it('leave the task as it is', async () => {
    const { runForce } = await import('./force-kernel');
    const task = toForceTask(graphOf(20));
    await runForce(task);
    expect(task).toEqual(toForceTask(graphOf(20)));
  });

  it('have nothing to do without nodes', async () => {
    const { kernel, fallback } = await both({ nodes: [], edges: [] });
    expect(kernel.x).toHaveLength(0);
    expect(fallback.x).toHaveLength(0);
  });
});

describe('without the kernel', () => {
  const task: ForceTask = toForceTask(graphOf(40));
  const expected = async () => (await import('./force-kernel')).runForce(task);

  it('JavaScript computes the same where there is no WebAssembly', async () => {
    const { x } = await expected();
    const { runForce } = await kernelsWith(undefined);
    const answer = await runForce(task);
    expect(answer.backend).toBe('js');
    expect(answer.x).toEqual(x);
  });

  it('JavaScript computes where a policy forbids to compile, and asks only once', async () => {
    const compile = vi.fn(() => Promise.reject(new Error('blocked by the Content Security Policy')));
    const { runForce } = await kernelsWith({ compile });
    expect((await runForce(task)).backend).toBe('js');
    expect((await runForce(task)).backend).toBe('js');
    expect(compile).toHaveBeenCalledTimes(1);
  });

  it('JavaScript computes when the memory is not enough', async () => {
    const real = WebAssembly;
    const { x } = await expected();
    const { runForce } = await kernelsWith({
      compile: real.compile.bind(real),
      instantiate: async (module: WebAssembly.Module) => {
        const { exports } = await real.instantiate(module);
        const { memory, ...others } = exports as { memory: WebAssembly.Memory; simulate: unknown };
        const full = {
          buffer: memory.buffer,
          grow: () => {
            throw new RangeError('no more memory');
          },
        };
        return { exports: { ...others, simulate: () => memory.buffer.byteLength + 1, memory: full } };
      },
    });
    const answer = await runForce(task);
    expect(answer.backend).toBe('js');
    expect(answer.x).toEqual(x);
  });
});
