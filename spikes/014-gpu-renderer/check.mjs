// The behaviour the spike claims, against the server build in Chromium.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { freePort, launch } from './browser.mjs';

const port = await freePort();
const server = spawn(process.execPath, ['dist/demo/server/server.mjs'], {
  cwd: import.meta.dirname,
  env: { ...process.env, PORT: String(port) },
  stdio: 'inherit',
});
const url = `http://localhost:${port}/`;
const MARK = `<script>for (const e of document.querySelectorAll('spike-root *')) e.__server = true;</script></body>`;
let failed = 0;
let browser;

async function test(name, run) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`);
  }
}

async function open(query) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const page = await context.newPage();
  const messages = [];
  page.on('console', (m) => /error|warning/.test(m.type()) && messages.push(m.text()));
  page.on('pageerror', (e) => messages.push(e.message));
  let html = '';
  await page.route(`${url}${query}`, async (route) => {
    const response = await route.fetch();
    html = await response.text();
    await route.fulfill({ response, body: html.replace('</body>', MARK) });
  });
  await page.goto(`${url}${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.bench?.ready());
  await page.waitForTimeout(100);
  return { page, context, messages, html: () => html };
}

const survey = (page) =>
  page.evaluate(() => ({
    canvases: document.querySelectorAll('canvas').length,
    svgEdges: [...document.querySelectorAll('.edge')].map((e) => e.dataset.id),
    nodes: document.querySelectorAll('.node').length,
    reusedNodes: [...document.querySelectorAll('.node')].filter((e) => e.__server).length,
  }));

/** Painted (not white) pixels of a 9x9 square of a screenshot. */
async function ink(page, x, y) {
  const png = await page.screenshot({ clip: { x: x - 4, y: y - 4, width: 9, height: 9 } });
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(9, 9).getContext('2d');
    context.drawImage(bitmap, 0, 0, 9, 9);
    const pixels = context.getImageData(0, 0, 9, 9).data;
    return pixels.filter((value, i) => i % 4 === 0 && value < 240).length;
  }, png.toString('base64'));
}

const selected = (page, id) =>
  page.evaluate((i) => window.bench.flow.internals().edges.find((e) => e.data.id === i).selected(), id);

const ALL = ['a-b', 'a-c', 'b-d', 'c-d', 'c-e'];
const STAYS_SVG = ['c-d', 'c-e']; // the custom type and the labelled edge

try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await launch();

  for (const layer of ['svg', 'canvas', 'webgl']) {
    const gpu = layer !== 'svg';
    const { page, context, messages, html } = await open(`?layer=${layer}`);

    await test(`${layer}: the server renders every edge as SVG and no canvas`, () => {
      for (const id of ALL) assert.ok(html().includes(`data-id="${id}"`), id);
      assert.ok(!html().includes('<canvas'));
    });
    await test(`${layer}: after hydration the right edges are SVG, server nodes are reused`, async () => {
      const state = await survey(page);
      assert.equal(state.canvases, gpu ? 1 : 0);
      assert.deepEqual(state.svgEdges.sort(), gpu ? STAYS_SVG : ALL);
      assert.equal(state.reusedNodes, 5);
    });
    await test(`${layer}: edges are painted (bezier, step, straight)`, async () => {
      for (const [x, y] of [[230, 68], [230, 150], [520, 68]]) assert.ok((await ink(page, x, y)) > 0, `${x},${y}`);
      assert.equal(await ink(page, 750, 400), 0);
    });
    await test(`${layer}: hit testing honours the interaction width of 20`, async () => {
      await page.mouse.click(520, 76); // 8 px off the straight edge
      assert.equal(await selected(page, 'b-d'), true);
      await page.mouse.click(520, 82); // 14 px off
      assert.equal(await selected(page, 'b-d'), true, 'a miss must not toggle');
      await page.mouse.click(520, 60);
      assert.equal(await selected(page, 'b-d'), false);
      await page.mouse.click(237, 150); // 7 px off the middle piece of the step edge
      assert.equal(await selected(page, 'a-c'), true);
      await page.mouse.click(237, 150);
    });
    if (gpu) {
      await test(`${layer}: every canvas edge is reachable and operable by keyboard`, async () => {
        await page.focus('button.cursor');
        const focused = () =>
          page.evaluate(() => [document.activeElement.dataset.id, document.activeElement.getAttribute('aria-label')]);
        const seen = [];
        for (let i = 0; i < 3; i++) {
          await page.keyboard.press('ArrowRight');
          await page.waitForTimeout(50);
          const [id, label] = await focused();
          assert.equal(label, `Edge from ${id[0]} to ${id[2]}`);
          seen.push(id);
        }
        assert.deepEqual(seen, ['a-b', 'a-c', 'b-d']);
        assert.equal((await survey(page)).svgEdges.length, 3, 'the cursor edge is promoted to SVG');
        await page.keyboard.press('Enter');
        assert.equal(await selected(page, 'b-d'), true);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(50);
        assert.equal(await page.evaluate(() => document.activeElement.className), 'cursor');
        assert.equal((await survey(page)).svgEdges.length, 2);
        assert.ok((await ink(page, 520, 68)) > 0, 'back on the canvas');
      });
    } else {
      await test('svg: every edge is focusable and labelled', async () => {
        assert.equal(await page.locator('.edge[tabindex="0"][aria-label]').count(), 5);
      });
    }
    await test(`${layer}: dragging a node moves the edge`, async () => {
      await page.evaluate(() => window.bench.flow.moveNode(3, { x: 620, y: 400 }));
      await page.waitForTimeout(100);
      assert.equal(await ink(page, 520, 68), 0);
      assert.ok((await ink(page, 520, 238)) > 0);
    });
    await test(`${layer}: no axe violations, no console messages`, async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), []);
      assert.deepEqual(messages, []);
    });
    await context.close();
  }

  await test('without a canvas context every edge stays SVG', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
    await page.goto(`${url}?layer=webgl`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);
    assert.deepEqual((await survey(page)).svgEdges.sort(), ALL);
    await context.close();
  });

  await test('level of detail: below the threshold node DOM is replaced by sprites, and returns', async () => {
    const { page, context, messages } = await open('?layer=webgl&lod=remove&edges=300&nodes=300');
    assert.equal((await survey(page)).nodes, 0);
    assert.equal((await survey(page)).canvases, 2);
    await page.evaluate(() => window.bench.viewport.set({ x: 0, y: 0, zoom: 1 }));
    await page.waitForTimeout(100);
    assert.equal((await survey(page)).nodes, 300);
    assert.equal((await survey(page)).canvases, 1);
    assert.deepEqual(messages, []);
    await context.close();
  });
} finally {
  await browser?.close();
  server.kill();
}
console.log(failed ? `${failed} failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
