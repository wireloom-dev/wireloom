import { simulate, type ForceTask } from './force';
import type { ForceAnswer } from './messages';

/** What `wasm/force.rs` exports. */
interface ForceExports {
  readonly memory: WebAssembly.Memory;
  /** The first byte that the kernel does not use itself. */
  readonly __heap_base: WebAssembly.Global<'i32'>;
  /** Runs the simulation on the arrays at `block`, and returns the end of what it needs. */
  readonly simulate: (block: number, n: number, m: number, repulsion: number, warmth: number, steps: number) => number;
}

const PAGE = 65_536;
/** The arrays start at multiples of 16 bytes. */
const align = (address: number): number => (address + 15) & ~15;

let compiled: Promise<WebAssembly.Module | null> | undefined;

/** The module, compiled once; `null` where there is no WebAssembly, no SIMD, or a policy that forbids it. */
function compile(): Promise<WebAssembly.Module | null> {
  compiled ??= import('./force-binary')
    .then(({ FORCE_WASM }) => WebAssembly.compile(Uint8Array.from(atob(FORCE_WASM), (char) => char.charCodeAt(0))))
    .catch(() => null);
  return compiled;
}

/** Runs a task in the kernel. The task is only read, so that the fallback can still take it when this fails. */
async function runInWasm(module: WebAssembly.Module, task: ForceTask): Promise<ForceAnswer> {
  // Each task has an instance and so a memory of its own, which goes with it: a memory never shrinks.
  const { exports } = await WebAssembly.instantiate(module);
  const { memory, simulate: run, __heap_base: heap } = exports as unknown as ForceExports;
  const { x, y, radius, free, source, target, length, strength, bias, repulsion, warmth, steps } = task;
  const block = align(heap.value);
  const end = run(block, x.length, source.length, 0, 0, 0);
  const missing = end - memory.buffer.byteLength;
  if (missing > 0) memory.grow(Math.ceil(missing / PAGE));
  let at = block;
  for (const array of [x, y, radius, free, source, target, length, strength, bias]) {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    new Uint8Array(memory.buffer, at).set(bytes);
    at = align(at + bytes.length);
  }
  run(block, x.length, source.length, repulsion, warmth, steps);
  return {
    x: new Float64Array(memory.buffer, block, x.length).slice(),
    y: new Float64Array(memory.buffer, align(block + x.byteLength), y.length).slice(),
    backend: 'wasm',
  };
}

/** Runs a force layout, in WebAssembly when there is any. Both ways give the same numbers to the last bit. */
export async function runForce(task: ForceTask): Promise<ForceAnswer> {
  const module = await compile();
  if (module) {
    try {
      return await runInWasm(module, task);
    } catch {
      // Not enough memory, for example. JavaScript has more to give.
    }
  }
  const x = task.x.slice();
  const y = task.y.slice();
  simulate({ ...task, x, y });
  return { x, y, backend: 'js' };
}
