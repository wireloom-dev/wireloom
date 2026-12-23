// WASM against JavaScript, with and without the cost of crossing the boundary, and the cost of a
// worker round trip. `node bench.mjs` after run.mjs built kernels.wasm. Fails if results differ.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import * as js from './kernels.mjs';

const file = await readFile(join(import.meta.dirname, '../dist/kernels.wasm'));
const { instance } = await WebAssembly.instantiate(file);
const wasm = instance.exports;

let seed = 11;
const random = (n) => (seed = (seed * 48271) % 2147483647) % n;

/** Median ms of one call, over enough repetitions to fill about 300 ms. */
function time(call) {
  for (let i = 0; i < 3; i++) call();
  const samples = [];
  const end = performance.now() + 300;
  while (samples.length < 5 || (performance.now() < end && samples.length < 200)) {
    const from = performance.now();
    call();
    samples.push(performance.now() - from);
  }
  return samples.sort((a, b) => a - b)[samples.length >> 1];
}

/** An array for JavaScript and a twin in linear memory with the same contents. */
function pair(Type, length, fill) {
  const own = Type.from({ length }, fill);
  const pointer = wasm.alloc(own.byteLength);
  return { own, pointer, view: () => new Type(wasm.memory.buffer, pointer, length) };
}
const load = (...arrays) => arrays.forEach((a) => a.view().set(a.own));

const rows = [];
function compare(name, inputs, output, runJs, runWasm, tolerance = 0) {
  load(...inputs, output);
  const scratch = new output.own.constructor(output.own.length);
  // Identical results first, from identical inputs.
  runJs();
  runWasm();
  if (!tolerance) assert.deepEqual(output.view().slice(), output.own, `${name}: results differ`);
  else
    output.view().forEach((v, i) => {
      const expected = output.own[i];
      assert.ok(Math.abs(v - expected) <= tolerance * (Math.abs(expected) + 100), `${name}: ${v} against ${expected}`);
    });
  const a = time(runJs);
  const b = time(runWasm);
  const c = time(() => {
    load(...inputs); // copy in
    runWasm();
    scratch.set(output.view()); // copy out
  });
  rows.push(`| ${name} | ${a.toFixed(3)} | ${b.toFixed(3)} | ${c.toFixed(3)} | ${(a / b).toFixed(2)}x | ${(a / c).toFixed(2)}x |`);
}

for (const n of [1_000, 10_000, 100_000]) {
  const boxes = pair(Float32Array, n * 4, (_, i) => (i % 4 < 2 ? random(10_000) : 0));
  for (let i = 0; i < n * 4; i += 4) {
    boxes.own[i + 2] = boxes.own[i] + 100;
    boxes.own[i + 3] = boxes.own[i + 1] + 40;
  }
  const out = pair(Uint32Array, n, () => 0);
  compare(
    `spatial query, hand written SIMD, ${n} boxes`,
    [boxes],
    out,
    () => js.scan(boxes.own, n, 2000, 2000, 3200, 2800, out.own),
    () => wasm.scan_simd(boxes.pointer, n, 2000, 2000, 3200, 2800, out.pointer),
  );
  compare(
    `spatial query, scan of ${n} boxes`,
    [boxes],
    out,
    () => js.scan(boxes.own, n, 2000, 2000, 3200, 2800, out.own),
    () => wasm.scan(boxes.pointer, n, 2000, 2000, 3200, 2800, out.pointer),
  );
}
for (const n of [1_000, 10_000, 100_000]) {
  const curves = pair(Float32Array, n * 8, () => random(1000));
  const out = pair(Float32Array, n * 4, () => 0);
  compare(`bezier bounds, ${n} curves`, [curves], out, () => js.bounds(curves.own, n, out.own), () =>
    wasm.bounds(curves.pointer, n, out.pointer),
  );
}
for (const n of [200, 1_000, 5_000]) {
  const pos = pair(Float32Array, n * 2, () => random(3000));
  const edges = pair(Uint32Array, n * 4, () => random(n));
  const disp = pair(Float32Array, n * 2, () => 0);
  // Positions are both input and output; each side advances its own copy.
  compare(
    `force layout step, ${n} nodes`,
    [pos, edges],
    disp,
    () => js.force(pos.own, n, edges.own, n * 2, disp.own),
    () => wasm.force(pos.pointer, n, edges.pointer, n * 2, disp.pointer),
  );
}
for (const n of [200, 1_000, 5_000]) {
  const xs = pair(Float32Array, n, () => random(3000));
  const ys = pair(Float32Array, n, () => random(3000));
  const disp = pair(Float32Array, n * 2, () => 0);
  compare(
    `repulsion, hand written f32 SIMD, ${n} nodes`,
    [xs, ys],
    disp,
    () => js.repel(xs.own, ys.own, n, disp.own),
    () => wasm.repel_simd(xs.pointer, ys.pointer, n, disp.pointer),
    1e-2,
  );
}
for (const [side, count] of [
  [100, 1],
  [100, 100],
  [300, 100],
]) {
  const grid = pair(Uint8Array, side * side, () => (random(100) < 20 ? 1 : 0));
  const pairs = pair(Uint32Array, count * 2, () => random(side * side));
  for (const cell of pairs.own) grid.own[cell] = 0;
  const out = pair(Uint32Array, count, () => 0);
  compare(
    `orthogonal routing, ${count} routes on ${side}x${side}`,
    [grid, pairs],
    out,
    () => js.route(grid.own, side, side, pairs.own, count, out.own),
    () => wasm.route(grid.pointer, side, side, pairs.pointer, count, out.pointer),
  );
}

console.log(`${cpus()[0].model.trim()}, Node ${process.version}, V8 ${process.versions.v8}, ${file.length} B of wasm`);
console.log('| kernel | JS ms | WASM ms | WASM + copy ms | speed-up | speed-up with copy |\n|---|---|---|---|---|---|');
console.log(rows.join('\n'));

const calls = 5_000_000;
let sum = 0;
const from = performance.now();
for (let i = 0; i < calls; i++) sum = wasm.add(sum, 1);
console.log(`\ncall boundary: ${(((performance.now() - from) * 1e6) / calls).toFixed(1)} ns per call (sum ${sum})`);

// The kernels are meant to run in a worker: what does getting there and back cost?
const worker = new Worker(
  `const { parentPort } = require('node:worker_threads');
   parentPort.on('message', ([data, transfer]) => parentPort.postMessage([data, transfer], transfer ? [data.buffer] : []));`,
  { eval: true },
);
const trip = (data, transfer) =>
  new Promise((resolve) => {
    worker.once('message', ([back]) => resolve(back));
    worker.postMessage([data, transfer], transfer ? [data.buffer] : []);
  });
for (const transfer of [false, true])
  for (const floats of [8, 80_000, 800_000]) {
    let data = new Float32Array(floats);
    const samples = [];
    for (let i = 0; i < 30; i++) {
      const start = performance.now();
      data = await trip(data, transfer);
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    console.log(`worker round trip, ${floats} floats ${transfer ? 'transferred' : 'copied'}: ${samples[15].toFixed(3)} ms`);
  }
await worker.terminate();
