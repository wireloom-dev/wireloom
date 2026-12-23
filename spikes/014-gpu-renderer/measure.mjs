// Frame times, hit testing, node level of detail and the price of server rendering.
// `node measure.mjs [edges|hits|lod|ssr]` after run.mjs built dist/demo.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { extname, join } from 'node:path';
import { freePort, launch } from './browser.mjs';

const only = process.argv[2];
const wants = (part) => !only || only === part;
const dist = join(import.meta.dirname, 'dist/demo/browser');
const server = createServer(async (request, response) => {
  const path = new URL(request.url ?? '/', 'http://x').pathname;
  const file = path === '/' ? '/index.csr.html' : path;
  response.setHeader('content-type', extname(file) === '.js' ? 'text/javascript' : 'text/html');
  response.end(await readFile(join(dist, file)).catch(() => ''));
});
await new Promise((resolve) => server.listen(0, resolve));
const url = `http://localhost:${server.address().port}/`;
// Without vsync, the time from frame to frame is what a frame costs.
const browser = await launch(['--disable-gpu-vsync', '--disable-frame-rate-limit']);

async function open(query, dpr = 1) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: dpr });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto(`${url}${query}`, { timeout: 600_000 });
  await page.waitForFunction(() => window.bench?.ready(), undefined, { timeout: 600_000 });
  const readyMs = await page.evaluate(() => performance.now());
  return { page, context, readyMs };
}

const probe = await open('');
const renderer = await probe.page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  return {
    gl: gl && info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'none',
    webgpu: 'gpu' in navigator,
    offscreen: 'transferControlToOffscreen' in HTMLCanvasElement.prototype,
  };
});
console.log(`${cpus()[0].model.trim()}, Chromium ${browser.version()}, pane 1200x800`);
console.log(JSON.stringify(renderer));
await probe.context.close();

const cell = ({ frame, script }) => `${frame.toFixed(1)} (${script.toFixed(1)})`;

if (wants('edges')) {
  console.log('\nms per frame (script ms), 2000 DOM nodes, whole graph in view');
  console.log('| dpr | edges | layer | ready ms | pan | zoom | drag one node |\n|---|---|---|---|---|---|---|');
  for (const dpr of [1, 2])
    for (const edges of [1, 1000, 5000, 20_000, 100_000])
      for (const layer of ['svg', 'canvas', 'webgl']) {
        if (edges === 1 && layer !== 'svg') continue; // the baseline: the nodes alone
        const { page, context, readyMs } = await open(`?layer=${layer}&edges=${edges}`, dpr);
        const run = (name) => page.evaluate((n) => window.bench[n](), name);
        const pan = await run('pan');
        const zoom = await run('zoom');
        const drag = await run('drag');
        console.log(
          `| ${dpr} | ${edges === 1 ? '0 (baseline)' : edges} | ${layer} | ${readyMs.toFixed(0)} | ${cell(pan)} | ${cell(zoom)} | ${cell(drag)} |`,
        );
        await context.close();
      }
}

if (wants('hits')) {
  console.log('\n| edges | index build ms | index query ms | colour pick ms | same edge | same hit or miss |\n|---|---|---|---|---|---|');
  for (const edges of [5000, 20_000, 100_000]) {
    const { page, context } = await open(`?layer=webgl&edges=${edges}`);
    const build = await page.evaluate(() => {
      const { gpu } = window.bench.flow.internals();
      const from = performance.now();
      new gpu.hits.constructor(gpu.scene);
      return performance.now() - from;
    });
    const hits = await page.evaluate(() => window.bench.hits(200));
    console.log(
      `| ${edges} | ${build.toFixed(0)} | ${hits.index.toFixed(3)} | ${hits.pick.toFixed(2)} | ${(hits.sameEdge * 100).toFixed(0)}% | ${(hits.sameHitOrMiss * 100).toFixed(0)}% |`,
    );
    await context.close();
  }
}

if (wants('lod')) {
  console.log('\nnode level of detail, WebGL edges (as many as nodes), zoomed out; ms per frame (script ms)');
  console.log('| nodes | mode | pan | zoom | drag | enter proxy ms | leave proxy ms |\n|---|---|---|---|---|---|---|');
  for (const nodes of [2000, 5000, 20_000])
    for (const lod of ['dom', 'hidden', 'remove']) {
      const { page, context } = await open(`?layer=webgl&nodes=${nodes}&edges=${nodes}&lod=${lod}`);
      const run = (name) => page.evaluate((n) => window.bench[n](), name);
      const pan = await run('pan');
      const zoom = await run('zoom');
      const drag = await run('drag');
      const toggle = (value) =>
        page.evaluate(async (z) => {
          const base = window.bench.viewport();
          const frame = () => new Promise(requestAnimationFrame);
          await frame();
          const from = performance.now();
          window.bench.viewport.set({ ...base, zoom: z });
          await frame();
          await frame();
          return performance.now() - from;
        }, value);
      const fitted = await page.evaluate(() => window.bench.viewport().zoom);
      const leave = await toggle(0.6);
      const enter = await toggle(fitted);
      console.log(
        `| ${nodes} | ${lod} | ${cell(pan)} | ${cell(zoom)} | ${cell(drag)} | ${enter.toFixed(0)} | ${leave.toFixed(0)} |`,
      );
      await context.close();
    }
}

if (wants('ssr')) {
  const port = await freePort();
  const app = spawn(process.execPath, ['dist/demo/server/server.mjs'], {
    cwd: import.meta.dirname,
    env: { ...process.env, PORT: String(port) },
  });
  const base = `http://localhost:${port}/`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  console.log('\n| edges | server render ms | HTML KB |\n|---|---|---|');
  for (const edges of [1000, 5000, 20_000]) {
    const from = performance.now();
    const html = await (await fetch(`${base}?edges=${edges}`)).text();
    console.log(`| ${edges} | ${(performance.now() - from).toFixed(0)} | ${(html.length / 1024).toFixed(0)} |`);
  }
  app.kill();
}

await browser.close();
server.close();
