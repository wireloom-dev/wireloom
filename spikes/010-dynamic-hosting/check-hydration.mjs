// Server-renders the built demo, hydrates it in Chromium and records which server elements survive.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { chromium } from 'playwright';

const port = await new Promise((resolve) => {
  const probe = createServer().listen(0, () => {
    const { port: free } = probe.address();
    probe.close(() => resolve(free));
  });
});
const server = spawn(process.execPath, ['dist/host/server/server.mjs'], {
  env: { ...process.env, PORT: String(port) },
  stdio: 'inherit',
});
const url = `http://localhost:${port}/`;

// Marks every server element before the deferred module scripts run.
const MARK = `<script>for (const e of document.querySelectorAll('app-root *')) e.__server = true;</script></body>`;

async function load(browser, query) {
  const page = await browser.newPage();
  const messages = [];
  page.on('console', (m) => messages.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => messages.push(`error: ${e.message}`));
  let serverHtml = '';
  await page.route(`${url}${query}`, async (route) => {
    const response = await route.fetch();
    serverHtml = await response.text();
    await route.fulfill({ response, body: serverHtml.replace('</body>', MARK) });
  });
  await page.goto(`${url}${query}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  return { page, messages, serverHtml };
}

function survey(page) {
  return page.evaluate(() => {
    const SVG = 'http://www.w3.org/2000/svg';
    const result = {};
    for (const id of ['components', 'templates', 'declarative']) {
      const section = document.getElementById(id);
      const elements = [...section.querySelectorAll('.node *, .node, svg.edge-layer, svg.edge-layer *')];
      const edges = [...section.querySelectorAll('.edge *')];
      result[id] = {
        elements: elements.length,
        reused: elements.filter((e) => e.__server).length,
        edgeElements: edges.length,
        edgeElementsOutsideSvg: edges.filter((e) => e.namespaceURI !== SVG).length,
        // A path that draws has a length: proof that it is rendered, not only present.
        pathsDrawn: [...section.querySelectorAll('.edge path')].filter((p) => p.getTotalLength() > 0).length,
      };
    }
    return result;
  });
}

const shows = (page, selector, value) =>
  page
    .waitForFunction(([s, v]) => document.querySelector(s)?.textContent.trim() === v, [selector, value], { timeout: 3000 })
    .then(() => true, () => false);

let failed = false;
const expect = (label, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  failed ||= !ok;
};

let browser;
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch();

  const main = await load(browser, '');
  const rendered = (main.serverHtml.match(/data-testid="wl__(node|edge)-/g) ?? []).length;
  expect(`server HTML holds 7 nodes and 6 edges (found ${rendered})`, rendered === 13);
  expect('server HTML carries the effect-written node positions', main.serverHtml.includes('translate(400px, 120px)'));
  const hydrated = await survey(main.page);
  console.log(JSON.stringify(hydrated));
  for (const [id, r] of Object.entries(hydrated)) {
    expect(`${id}: every server element reused (${r.reused}/${r.elements})`, r.elements > 0 && r.reused === r.elements);
    expect(`${id}: edges in the SVG namespace`, r.edgeElementsOutsideSvg === 0);
  }
  const stats = await main.page.evaluate(() => window.ng?.ɵgetHydrationStats?.());
  if (stats) console.log('hydration stats', JSON.stringify(stats));

  // Events and updates work on the reused DOM; views created afterwards are correct too.
  await main.page.click('#components .count');
  expect('Eager component reacts to its own event', await shows(main.page, '#components .count', '6'));
  // The node overlaps the button: dispatch straight at it.
  await main.page.dispatchEvent('#components .button', 'click');
  expect('edge component reacts to its own event', await shows(main.page, '#components .button text', '1'));
  await main.page.click('#update');
  expect('component inputs update', await shows(main.page, '#components .x', '207'));
  expect('template context updates', await shows(main.page, '#templates .x', '207'));
  await main.page.click('#declarative .move');
  expect('declarative model writes back', await shows(main.page, '#position', '10'));
  await main.page.click('#add');
  await main.page
    .waitForSelector('[data-testid="wl__edge-te4"] path', { state: 'attached', timeout: 3000 })
    .catch(() => undefined);
  const added = await survey(main.page);
  for (const id of ['components', 'templates']) {
    expect(`${id}: edge created on the client is SVG and drawn`, added[id].edgeElementsOutsideSvg === 0 && added[id].pathsDrawn === hydrated[id].pathsDrawn + 1);
  }
  const noise = main.messages.filter((m) => /^(error|warning):/.test(m));
  expect(`zero console errors and warnings ${noise.join(' | ')}`, noise.length === 0);
  main.messages.filter((m) => /hydrat/i.test(m)).forEach((m) => console.log(m));

  const inserted = await load(browser, '?strategy=insert');
  const after = await survey(inserted.page);
  console.log('createComponent + insert:', JSON.stringify(after.components));
  expect(
    `createComponent + insert does not reuse the server DOM (${after.components.reused}/${after.components.elements})`,
    after.components.reused < hydrated.components.reused,
  );
  inserted.messages.filter((m) => /^(error|warning):|hydrat/i.test(m)).forEach((m) => console.log(m.slice(0, 300)));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
