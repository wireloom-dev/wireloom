// Runs the bench build in Chromium: creation time, retained heap, update cost.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { cpus } from 'node:os';
import { chromium } from 'playwright';

const dist = join(import.meta.dirname, 'dist/bench/browser');
const server = createServer(async (request, response) => {
  const path = request.url === '/' ? '/index.html' : (request.url ?? '/');
  response.setHeader('content-type', extname(path) === '.js' ? 'text/javascript' : 'text/html');
  response.end(await readFile(join(dist, path)).catch(() => ''));
});
await new Promise((resolve) => server.listen(0, resolve));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();

async function fresh() {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error', e.message));
  await page.goto(url);
  await page.waitForFunction(() => 'bench' in window);
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize;
  };
  return { page, heap };
}

const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const MODES = ['plain', 'template', 'context', 'inputs', 'inputs-eager', 'host-binding', 'host-effect'];

console.log(`${cpus()[0].model.trim()}, ${cpus().length} threads, Chromium ${browser.version()}`);
console.log('| mode | nodes | create us/node | heap B/node | move 1: ms (list refreshes) | move 100: ms |');
console.log('|---|---|---|---|---|---|');
for (const count of [1000, 10000]) {
  for (const mode of MODES) {
    const { page, heap } = await fresh();
    const run = (m, n) => page.evaluate(([a, b]) => window.bench.mount(a, b), [m, n]);
    const clear = () => page.evaluate(() => window.bench.unmount());
    // Warm up, then take the heap before the first retained mount.
    await run(mode, 200);
    await clear();
    const before = await heap();
    await run(mode, count);
    const bytes = ((await heap()) - before) / count;
    const one = await page.evaluate(() => window.bench.update(1, 200));
    const hundred = await page.evaluate(() => window.bench.update(100, 200));
    const times = [];
    for (let i = 0; i < 5; i++) {
      await clear();
      times.push(await run(mode, count));
    }
    console.log(
      `| ${mode} | ${count} | ${((median(times) * 1000) / count).toFixed(1)} | ${bytes.toFixed(0)} | ${one.ms.toFixed(3)} (${one.listRefreshes}) | ${hundred.ms.toFixed(3)} |`,
    );
    await page.close();
  }
}

const { page, heap } = await fresh();
const before = await heap();
await page.evaluate(() => window.bench.injectors(10000));
console.log(`Injector.create, one provider, resolved once: ${(((await heap()) - before) / 10000).toFixed(0)} B each`);
console.log(`undeclared input in production: ${await page.evaluate(() => window.bench.undeclared())}`);
await browser.close();
server.close();
