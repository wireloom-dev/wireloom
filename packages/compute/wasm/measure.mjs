// The force layout in a worker of a real browser: the kernel, its fallback in JavaScript, and `forceEngine()` of
// `@wireloom/layout/d3-force`. The time is the one the page waits, from the graph to the places, so the way to the
// worker and back is in it. Needs `pnpm install` and a quiet machine:
//   node packages/compute/wasm/measure.mjs [chromium|firefox|webkit] [nodes,...]
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { cpus } from 'node:os';
import { join } from 'node:path';
import * as playwright from '@playwright/test';

const [browserName = 'chromium', sizes = '200,500,1000,2000,5000'] = process.argv.slice(2);
const packages = join(import.meta.dirname, '../..');
const from = (path) => JSON.stringify(join(packages, path));

const compute = `import { serveCompute } from ${from('compute/src/serve-compute.ts')}; serveCompute();`;
const workers = {
  kernel: compute,
  fallback: compute,
  d3: `import { serveLayout } from ${from('layout/src/worker-engine.ts')};
    import { forceEngine } from ${from('layout/d3-force/force-engine.ts')}; serveLayout(forceEngine());`,
};
const page = `
  import { ComputeWorker } from ${from('compute/src/compute-worker.ts')};
  import { toForceLayout, toForceTask } from ${from('compute/src/force-graph.ts')};
  import { graphOf } from ${from('compute/src/graphs.test-d.ts')};
  import { workerEngine } from ${from('layout/src/worker-engine.ts')};
  const start = (name) => new Worker('/' + name + '.js', { type: 'module' });
  const compute = (name) => {
    const worker = new ComputeWorker(() => start(name));
    return async (graph) => {
      const { x, y } = await worker.run(toForceTask(graph)).answer;
      return toForceLayout(graph, x, y);
    };
  };
  const layout = workerEngine(() => start('d3'));
  const ways = {
    kernel: compute('kernel'),
    fallback: compute('fallback'),
    d3: (graph) => layout.layout(graph, new AbortController().signal),
  };
  window.measure = async (count, rounds) => {
    const { nodes, edges, ...rest } = graphOf(count);
    const graph = {
      ...rest,
      nodes: nodes.map((node) => ({ ...node, fixed: false })),
      edges: edges.map((edge, index) => ({ ...edge, id: String(index) })),
      direction: 'TB',
      incremental: false,
    };
    const times = Object.fromEntries(Object.keys(ways).map((name) => [name, []]));
    for (let round = -1; round < rounds; round++) {
      for (const [name, run] of Object.entries(ways)) {
        const begin = performance.now();
        await run(graph);
        // The first round loads and warms up.
        if (round >= 0) times[name].push(performance.now() - begin);
      }
    }
    return times;
  };`;

const files = new Map([['/', ['text/html', '<!doctype html><script type="module" src="/page.js"></script>']]]);
for (const [name, contents] of Object.entries({ ...workers, page })) {
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: join(packages, 'layout'), loader: 'ts' },
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    // Without WebAssembly the fallback answers.
    banner: { js: name === 'fallback' ? 'globalThis.WebAssembly = undefined;' : '' },
    external: name === 'page' ? ['@angular/*'] : [],
  });
  files.set(`/${name}.js`, ['text/javascript', outputFiles[0].text]);
}
const server = createServer(({ url }, response) => {
  const [type, content] = files.get(url) ?? ['text/plain', ''];
  response.writeHead(files.has(url) ? 200 : 404, { 'content-type': type }).end(content);
});
await new Promise((done) => server.listen(0, 'localhost', done));

const browser = await playwright[browserName].launch();
try {
  const tab = await browser.newPage();
  tab.on('pageerror', (error) => console.error(error));
  await tab.goto(`http://localhost:${server.address().port}/`);
  await tab.waitForFunction(() => 'measure' in globalThis);
  console.log(`${browserName} ${browser.version()}, ${cpus()[0].model.trim()}. Median (lowest to highest) in ms.`);
  console.log('| Nodes | Kernel | Fallback | d3-force | Kernel against fallback | Kernel against d3-force |');
  console.log('|---|---|---|---|---|---|');
  for (const count of sizes.split(',').map(Number)) {
    const times = await tab.evaluate(([n, rounds]) => globalThis.measure(n, rounds), [count, count > 1000 ? 5 : 15]);
    const middle = {};
    const cells = Object.entries(times).map(([name, all]) => {
      all.sort((a, b) => a - b);
      middle[name] = all[all.length >> 1];
      return `${middle[name].toFixed(1)} (${all[0].toFixed(1)} to ${all.at(-1).toFixed(1)})`;
    });
    const ratios = ['fallback', 'd3'].map((name) => `${(middle[name] / middle.kernel).toFixed(1)}x`);
    console.log(`| ${[count, ...cells, ...ratios].join(' | ')} |`);
  }
} finally {
  await browser.close();
  server.close();
}
