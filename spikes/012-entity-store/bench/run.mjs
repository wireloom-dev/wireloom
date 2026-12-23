// node spikes/012-entity-store/bench/run.mjs [sizes…]
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const outfile = fileURLToPath(new URL('../../../dist/spike-012/bench.mjs', import.meta.url));
await build({
  entryPoints: [fileURLToPath(new URL('./bench.ts', import.meta.url))],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  define: { ngDevMode: 'false' },
  outfile,
  logLevel: 'warning',
});

const sizes = process.argv.slice(2).map(Number);
if (sizes.length === 0) sizes.push(1000, 10_000, 50_000);
const rows = new Map();
for (const size of sizes) {
  for (const design of ['a', 'b', 'c']) {
    const out = execFileSync(
      process.execPath,
      ['--expose-gc', '--max-old-space-size=8192', outfile, design, String(size)],
      { encoding: 'utf8', maxBuffer: 1 << 24 },
    );
    rows.set(`${size} ${design}`, JSON.parse(out));
    console.error(`done ${size} ${design}`);
  }
}

const format = (v) => (v === undefined ? '-' : v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v.toFixed(4));
function table(title, keys) {
  console.log(`\n### ${title}\n\n| nodes | design | ${keys.join(' | ')} |\n|${'---|'.repeat(keys.length + 2)}`);
  for (const [name, row] of rows) {
    const [size, design] = name.split(' ');
    if (keys.every((k) => row[k] === undefined)) continue;
    console.log(`| ${size} | ${design} | ${keys.map((k) => format(row[k])).join(' | ')} |`);
  }
}
console.log(`Node ${process.version}, ${cpus()[0].model.trim()}, ngDevMode=false, one edge per node.`);
table('Memory, bytes per node with its edge', ['loadedBytes', 'liveBytes', 'watcherBytes']);
table('Load, replace, clear, ms (every entity rendered)', ['load', 'replace', 'clear']);
table('Drag frame, ms, median (every entity rendered)', ['drag1', 'drag100', 'dragParent']);
table('Drag frame, ms, median (200 rendered)', ['culledDrag1', 'culledDragParent']);
table('Write-back and reconcile, ms', ['writeBack', 'reconcileOne']);
table('Transaction path, ms per frame', ['transaction1', 'direct1', 'transaction100', 'direct100']);
