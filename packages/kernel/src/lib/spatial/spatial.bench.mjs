// The cost of both indexes for 1k, 10k and 100k entries. Plain Node, no build needed:
//   node packages/kernel/src/lib/spatial/spatial.bench.mjs [entries ...]
// Times are medians in milliseconds. The layout is a diagram: nodes of 150 by 40 to 80 in a grid
// with gaps, some moved out of line. The viewport shows 1920 by 1080, which is about 80 of them.
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';

// The sources import each other as `./name.js`, the name after the build.
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith('.') ? specifier.replace(/\.js$/, '.ts') : specifier, context),
});
const { GridIndex, LinearIndex } = await import('./index.ts');

const WARM_UP = 20;

/** The median time of one call, from samples long enough for the clock. */
function measure(action, samples, callsPerSample) {
  const times = [];
  for (let sample = -WARM_UP; sample < samples; sample++) {
    const from = performance.now();
    for (let call = 0; call < callsPerSample; call++) action();
    if (sample >= 0) times.push((performance.now() - from) / callsPerSample);
  }
  return times.sort((a, b) => a - b)[Math.floor(samples / 2)];
}

/** Whole numbers below a limit, the same in every run. */
function sequence(seed) {
  let state = seed;
  return (limit) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * limit);
  };
}

function entriesOf(count) {
  const random = sequence(1);
  const columns = Math.ceil(Math.sqrt(count));
  return Array.from({ length: count }, (_, n) => ({
    id: `n${n}`,
    value: n,
    rect: {
      x: (n % columns) * 200 + random(50),
      y: Math.floor(n / columns) * 120 + random(40),
      width: 150,
      height: 40 + random(40),
    },
  }));
}

function benchmark(Index, entries) {
  const random = sequence(2);
  const width = Math.ceil(Math.sqrt(entries.length)) * 200;
  const height = Math.ceil(Math.sqrt(entries.length)) * 120;
  const build = measure(() => new Index().load(entries), 15, 1);

  const index = new Index();
  index.load(entries);
  const found = [];
  let matches = 0;
  const update = measure(
    () => {
      const entry = index.get(`n${random(entries.length)}`);
      index.update({ ...entry, rect: { ...entry.rect, x: entry.rect.x + random(41) - 20 } });
    },
    101,
    1000,
  );
  const viewport = measure(
    () => {
      const rect = { x: random(width), y: random(height), width: 1920, height: 1080 };
      matches += index.search(rect, true, found).length;
    },
    101,
    20,
  );
  const nearest = measure(
    () => {
      if (index.nearest({ x: random(width), y: random(height) }, 20)) matches++;
    },
    101,
    20,
  );
  if (matches === 0) throw new Error('no query found anything');
  return { build, update, viewport, nearest };
}

const requested = process.argv.slice(2).map(Number);
if (requested.some((count) => !Number.isInteger(count) || count < 1)) {
  throw new Error('The arguments are numbers of entries.');
}
const rows = [];
for (const count of requested.length > 0 ? requested : [1000, 10_000, 100_000]) {
  const entries = entriesOf(count);
  for (const Index of [LinearIndex, GridIndex]) {
    const times = Object.entries(benchmark(Index, entries)).map(([name, time]) => [
      `${name} (ms)`,
      time.toPrecision(3),
    ]);
    rows.push({ entries: count, index: Index.name, ...Object.fromEntries(times) });
  }
}
console.table(rows);
