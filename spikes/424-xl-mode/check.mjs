// Edits a graph with the prototype as a person does, with the pointer and the keys of the browser:
//   node spikes/424-xl-mode/measure.mjs --build && node spikes/424-xl-mode/check.mjs [--nodes 100000] [--shots <directory>]
/* global window, document */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({
  options: {
    nodes: { type: 'string', default: '100000' },
    document: { type: 'string', default: 'worker' },
    shots: { type: 'string' },
  },
});
const count = Number(values.nodes);

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  const types = { '.js': 'text/javascript', '.css': 'text/css' };
  readFile(join(import.meta.dirname, 'dist/browser', path === '/' ? 'index.html' : path)).then(
    (body) => response.setHeader('content-type', types[extname(path)] ?? 'text/html').end(body),
    () => response.writeHead(404).end(),
  );
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});

async function open(view) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const address = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(`${address}?mode=xl&nodes=${count}&view=${view}&document=${values.document}`);
  await page.waitForFunction(() => window.measure);
  await page.evaluate(() => window.measure.first());
  const settle = () => page.waitForTimeout(250);
  const state = () =>
    page.evaluate(() => {
      const { store, lens, middle } = window.xl;
      const alive = (flags, size) => flags.subarray(0, size).reduce((sum, flag) => sum + (flag & 2 ? 0 : 1), 0);
      const { columns } = store;
      return {
        selected: store.selected(),
        nodes: alive(columns.nodeFlags, columns.nodeCount),
        edges: alive(columns.edgeFlags, columns.edgeCount),
        real: lens.nodes().length,
        elements: document.querySelectorAll('.angular-flow__node').length,
        middle: { ...store.place(middle) },
        first: { ...store.place(0) },
        status: document.querySelector('[role=status]').textContent,
      };
    });
  const at = () => page.evaluate(() => window.xl.editor.middle());
  const shot = async (name) => {
    if (!values.shots) return;
    mkdirSync(values.shots, { recursive: true });
    await page.screenshot({ path: join(values.shots, `xl-${view}-${name}.png`) });
  };
  const drag = async (from, dx, dy, name) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 4 });
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 4 });
    if (name) await shot(name);
    await page.mouse.up();
    await settle();
  };
  return { page, state, at, shot, drag, settle, errors };
}

// The library drags a real node from where the pointer passes the threshold, as xyflow does, so the first move is lost.
const near = (a, b, tolerance = 1) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
let failed = 0;
async function test(name, run) {
  try {
    await run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}`);
  }
}

const edges = Math.round(count * 1.2);

{
  const { page, state, at, shot, drag, settle, errors } = await open('near');
  await settle();
  await test('near: the nodes in view are real, the others are not', async () => {
    const { real, elements, nodes } = await state();
    assert.equal(nodes, count);
    assert.equal(real, elements);
    assert.ok(real > 20 && real < 120, `${real} real nodes`);
    await shot('start');
  });
  await test('near: a click selects one node', async () => {
    const { x, y } = await at();
    await page.mouse.click(x, y);
    await settle();
    assert.deepEqual((await state()).selected, { nodes: 1, edges: 0 });
  });
  await test('near: a drag moves a real node, and undo takes it back', async () => {
    const before = await state();
    await drag(await at(), 60, 30, 'drag');
    const after = await state();
    near(after.middle.x - before.middle.x, 60, 8);
    near(after.middle.y - before.middle.y, 30, 4);
    await page.keyboard.press('Control+z');
    await settle();
    near((await state()).middle.x, before.middle.x);
    const place = await page.evaluate(() => {
      const box = document.querySelector(`[data-id="n${window.xl.middle}"]`).getBoundingClientRect();
      return { element: box.x + box.width / 2, picture: window.xl.editor.middle().x };
    });
    near(place.element, place.picture);
  });
  await test('near: a connection adds an edge', async () => {
    const { x, y } = await at();
    await drag({ x, y: y + 25 }, 200, 80);
    assert.equal((await state()).edges, edges + 1);
  });
  await test('near: delete removes the node and its edges, undo brings them back', async () => {
    const { x, y } = await at();
    await page.mouse.click(x, y);
    await settle();
    const before = await state();
    await page.keyboard.press('Delete');
    await settle();
    const after = await state();
    assert.equal(after.nodes, count - 1);
    assert.ok(after.edges < before.edges);
    assert.equal(after.real, before.real - 1);
    await page.keyboard.press('Control+z');
    await settle();
    assert.equal((await state()).nodes, count);
    assert.equal((await state()).edges, before.edges);
  });
  await test('near: pan brings other nodes, zoom out makes all of them pictures', async () => {
    const before = await page.evaluate(() => window.xl.lens.nodes().map(({ id }) => id));
    await drag({ x: 500, y: 240 }, -450, 0);
    const after = await page.evaluate(() => window.xl.lens.nodes().map(({ id }) => id));
    assert.ok(after.some((id) => !before.includes(id)));
    await page.mouse.move(600, 400);
    for (let step = 0; step < 6; step++) await page.mouse.wheel(0, 300);
    await settle();
    assert.equal((await state()).real, 0);
    await shot('zoomed-out');
  });
  await test('near: everything selected moves together', async () => {
    await page.evaluate(() => window.xl.editor.home());
    await settle();
    await page.keyboard.press('Control+a');
    await settle();
    assert.equal((await state()).selected.nodes, count);
    const before = await state();
    await drag(await at(), 40, 20);
    const after = await state();
    near(after.middle.x - before.middle.x, 40, 6);
    near(after.first.x - before.first.x, after.middle.x - before.middle.x, 0.1);
  });
  assert.deepEqual(errors, []);
  await page.close();
}
{
  const { page, state, at, shot, drag, settle, errors } = await open('mid');
  await settle();
  await test('far: no node is real, and a click selects a picture', async () => {
    const { x, y } = await at();
    await page.mouse.click(x, y);
    await settle();
    const { real, selected } = await state();
    assert.equal(real, 0);
    assert.deepEqual(selected, { nodes: 1, edges: 0 });
    await shot('start');
  });
  await test('far: a drag moves a picture', async () => {
    const before = await state();
    await drag(await at(), 50, 20);
    const after = await state();
    near(after.middle.x - before.middle.x, 200, 5);
    near(after.first.x, before.first.x);
  });
  await test('far: a rectangle selects many, and they move together', async () => {
    await page.keyboard.down('Shift');
    await drag({ x: 200, y: 200 }, 700, 400);
    await page.keyboard.up('Shift');
    const before = await state();
    assert.ok(before.selected.nodes > 50, `${before.selected.nodes} selected`);
    await drag(await at(), 30, 30, 'drag-many');
    near((await state()).middle.x - before.middle.x, 120, 5);
    await page.keyboard.press('Control+z');
    await settle();
    near((await state()).middle.x, before.middle.x);
  });
  await test('far: a click on nothing clears the selection, a click on an edge selects it', async () => {
    await page.mouse.click(1195, 5);
    await settle();
    const point = await page.evaluate(() => {
      const { store } = window.xl;
      const flow = document
        .querySelector('.angular-flow__viewport')
        .style.transform.match(/-?[\d.]+/g)
        .map(Number);
      const [x, y, zoom] = flow;
      for (let px = 100; px < 1100; px += 3) {
        for (let py = 100; py < 700; py += 7) {
          const at = { x: (px - x) / zoom, y: (py - y) / zoom };
          if (store.nodeAt(at) === undefined && store.edgeAt(at, 4 / zoom) !== undefined) return { px, py };
        }
      }
    });
    await page.mouse.click(point.px, point.py);
    await settle();
    assert.deepEqual((await state()).selected, { nodes: 0, edges: 1 });
  });
  await test('a node is added with an edge, found by its text, and the document can be saved', async () => {
    const before = await state();
    await page.evaluate(() => window.xl.editor.add());
    await settle();
    const after = await state();
    assert.equal(after.nodes, before.nodes + 1);
    assert.equal(after.edges, before.edges + 1);
    const found = await page.evaluate(async () => {
      const { store } = window.xl;
      const { nodes } = await store.send({ do: 'find', text: 'New', limit: 5 });
      const find = store.last.whole;
      const { text } = await store.send({ do: 'save' });
      const saved = JSON.parse(new TextDecoder().decode(text));
      return {
        labels: nodes.map(({ node }) => node.data.label),
        size: saved.nodes.length,
        find,
        save: store.last.whole,
      };
    });
    assert.deepEqual(found.labels, ['New']);
    assert.equal(found.size, after.nodes);
    console.log(`     find ${found.find.toFixed(1)} ms, save ${found.save.toFixed(0)} ms, ${after.status}`);
  });
  assert.deepEqual(errors, []);
  await page.close();
}
{
  const { shot, settle, state, at, page, drag } = await open('far');
  await settle();
  await test('the whole graph is in view, and a node can be dragged in it', async () => {
    await shot('start');
    const before = await state();
    const { x, y } = await at();
    await page.mouse.move(x, y);
    await drag({ x, y }, 30, 20);
    assert.ok((await state()).middle.x > before.middle.x + 100);
    await shot('dragged');
  });
}
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
