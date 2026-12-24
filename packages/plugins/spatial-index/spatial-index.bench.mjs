// The indexes of this plugin against the default `GridIndex`, on the graph shape each one is meant for and on the
// others. Plain Node, no build needed, under a minute:
//   node packages/plugins/spatial-index/spatial-index.bench.mjs [entries]
// Times are medians in microseconds, where nothing else is said.
import { registerHooks } from 'node:module';
import { performance } from 'node:perf_hooks';

// The sources import the kernel by its name, and each other without an ending or with the one after the build.
const kernel = new URL('../../kernel/src/public-api.ts', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@wireloom/kernel') return next(kernel, context);
    if (!specifier.startsWith('.')) return next(specifier, context);
    return next(`${specifier.replace(/\.(js|ts)$/, '')}.ts`, context);
  },
});
const { GridIndex } = await import('@wireloom/kernel');
const { dynamicRTree } = await import('./dynamic-r-tree.ts');
const { hierarchicalGrid } = await import('./hierarchical-grid.ts');
const { packedRTree } = await import('./packed-r-tree.ts');

const COUNT = Number(process.argv[2] ?? 100_000);
if (!Number.isInteger(COUNT) || COUNT < 1000) throw new Error('The argument is a number of entries, 1000 or more.');

const indexes = { default: () => new GridIndex(), packedRTree, dynamicRTree, hierarchicalGrid };

/** Numbers from 0 to 1, the same in every run. */
function sequence(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A diagram as a layout makes it: nodes of 150 by 40 to 80 in columns and rows, a little out of line. */
function regular(random) {
  const columns = Math.ceil(Math.sqrt(COUNT));
  return Array.from({ length: COUNT }, (_, n) => ({
    x: (n % columns) * 200 + random() * 50,
    y: Math.floor(n / columns) * 120 + random() * 40,
    width: 150,
    height: 40 + random() * 40,
  }));
}

/** Clusters of very different size, crowded in the middle and far apart, as a force layout or an import makes them. */
function skewed(random) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const clusters = Array.from({ length: 200 }, () => ({ x: random() * 1e6, y: random() * 1e6 }));
  return Array.from({ length: COUNT }, () => {
    // The first cluster has one node in eight, the last ones have one in a thousand.
    const at = clusters[Math.floor(200 ** random()) - 1];
    const spread = 2000;
    return { x: at.x + normal() * spread, y: at.y + normal() * spread, width: 150, height: 40 + random() * 40 };
  });
}

/** Groups in groups, from 150 to 200,000 wide: 25 nodes in a group, 16 groups in the next, and so on. */
function nested(random) {
  const rects = [];
  const widthOf = (level) => (level === 0 ? 160 : 20 + (level === 1 ? 5 : 4) * widthOf(level - 1));
  const add = (x, y, level) => {
    if (level === 0) {
      rects.push({ x: x + 5, y: y + 5, width: 150, height: 40 + random() * 40 });
      return;
    }
    const inner = level === 1 ? 5 : 4;
    const step = widthOf(level - 1);
    rects.push({ x: x + 1, y: y + 1, width: widthOf(level) - 2, height: widthOf(level) - 2 });
    for (let n = 0; n < inner * inner && rects.length < COUNT; n++) {
      add(x + 10 + (n % inner) * step, y + 10 + Math.floor(n / inner) * step, level - 1);
    }
  };
  for (let n = 0; rects.length < COUNT; n++) add((n % 4) * widthOf(5), Math.floor(n / 4) * widthOf(5), 5);
  return rects;
}

/**
 * The median time of one call for each index, in milliseconds. The indexes take turns, so whatever else runs on the
 * machine slows all of them down, and a sample is long enough for the clock.
 */
function compare(actions, samples, calls) {
  const times = actions.map(() => []);
  for (let sample = -5; sample < samples; sample++) {
    actions.forEach((action, n) => {
      const from = performance.now();
      for (let call = 0; call < calls; call++) action();
      if (sample >= 0) times[n].push((performance.now() - from) / calls);
    });
  }
  return times.map((all) => all.sort((a, b) => a - b)[Math.floor(samples / 2)]);
}

const names = Object.keys(indexes);
const makers = Object.values(indexes);

/** The measurements of one shape: a row for each question, with a time for each index. */
function run(rects) {
  const entries = rects.map((rect, n) => ({ id: `n${n}`, rect, value: n }));
  const made = makers.map((create) => create());
  for (const index of made) index.load(entries);

  /** The same action for each index, with the same random numbers. */
  const forEach = (samples, calls, action) =>
    compare(
      made.map((index) => {
        const random = sequence(2);
        // Where people look: at the entries, and not at a random place, which is empty in most layouts.
        return () => action(index, entries[Math.floor(random() * entries.length)], random);
      }),
      samples,
      calls,
    ).map((time) => time * 1000);
  const found = [];
  const search =
    (width, height) =>
    (index, { rect: { x, y } }) =>
      index.search({ x: x - width / 2, y: y - height / 2, width, height }, true, found);

  /** Entries come and go, and each time somebody asks. An index that sorts again now and then does so in here. */
  const churn = (index, random) => {
    const view = search(1920, 1080);
    let longest = 0;
    const from = performance.now();
    for (let step = 0; step < 4000; step++) {
      const { id, rect, value } = entries[Math.floor(random() * entries.length)];
      const start = performance.now();
      index.remove(id);
      index.insert({ id, value, rect });
      view(index, { rect });
      longest = Math.max(longest, performance.now() - start);
    }
    return { mean: ((performance.now() - from) / 4000) * 1000, longest };
  };
  const churned = made.map(() => []);
  const random = sequence(3);

  const rows = {
    // The first query is part of the build: an index may leave the work to it.
    'build (ms)': compare(
      makers.map((create) => () => {
        const index = create();
        index.load(entries);
        index.at({ x: 0, y: 0 });
      }),
      9,
      1,
    ),
    'view of 1920 by 1080': forEach(101, 20, search(1920, 1080)),
    'view at a zoom of 0.1': forEach(41, 1, search(19_200, 10_800)),
    'square of 40 by 40': forEach(101, 100, search(40, 40)),
    'nearest within 20': forEach(101, 100, (index, { rect: { x, y } }) => index.nearest({ x: x - 10, y: y - 10 }, 20)),
    'update of one entry': forEach(101, 200, (index, { id }, random) => {
      const { rect, value } = index.get(id);
      index.update({ id, value, rect: { ...rect, x: rect.x + random() * 40 - 20 } });
    }),
    'view after these updates': forEach(101, 20, search(1920, 1080)),
  };
  for (let round = 0; round < 5; round++) made.forEach((index, n) => churned[n].push(churn(index, random)));
  const middle = (key) => churned.map((rounds) => rounds.map((round) => round[key]).sort((a, b) => a - b)[2]);
  rows['remove, insert and view (mean)'] = middle('mean');
  rows['the longest of these (ms)'] = middle('longest');
  return rows;
}

for (const [name, shape] of Object.entries({ regular, skewed, nested })) {
  const rects = shape(sequence(1));
  console.log(`\n${name}, ${rects.length} entries`);
  const digits = (time) => Number(time.toPrecision(3));
  const rows = Object.entries(run(rects)).map(([question, times]) => [
    question,
    Object.fromEntries(times.map((time, n) => [names[n], digits(time)])),
  ]);
  console.table(Object.fromEntries(rows));
}
