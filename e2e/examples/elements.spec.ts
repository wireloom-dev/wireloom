// The element in pages that are no Angular application: plain HTML, React and Vue. The pages are the samples of the
// guide, bundled by the script of the guide from the built packages, as a team without Angular would do it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import type { BrowserContext, Page } from '@playwright/test';
import type { BuildOptions, BuildResult, Plugin } from 'esbuild';
import { center, drag, edges, expect, handle, node, nodes, open, pages, painted, test } from './support';

// Not `fullyParallel` as the other specs: one worker makes the bundles once.
test.describe.configure({ mode: 'default' });

pages('elements');

const samples = fileURLToPath(new URL('../../apps/docs/src/samples/plugins/elements/', import.meta.url));
const sample = (name: string): string => readFileSync(samples + name, 'utf8');

/** Imports a script that has no types. */
const load = (path: string): Promise<unknown> => import(new URL(path, import.meta.url).href);

/** An application has the packages in its `node_modules`. Here they are in `dist`. */
const built = (modules: ReadonlyMap<string, string>): Plugin => ({
  name: 'built',
  setup(build) {
    build.onResolve({ filter: /^@wireloom\// }, ({ path }) => {
      const name = path.slice('@wireloom/'.length);
      if (name.endsWith('.css')) return { path: fileURLToPath(new URL(`../../dist/${name}`, import.meta.url)) };
      const module = modules.get(name.replaceAll('/', '-'));
      return module === undefined ? undefined : { path: module, sideEffects: false };
    });
  },
});

const files = new Map<string, string>();

/** Bundles files as the guide says, and serves what comes out. */
async function add(options: BuildOptions): Promise<void> {
  const { bundle } = (await load('../../apps/docs/src/samples/plugins/elements/build-element.mjs')) as {
    bundle: (options: BuildOptions) => Promise<BuildResult>;
  };
  const { entryPoints } = (await load('../../tools/build/packages.mjs')) as {
    entryPoints: () => readonly { readonly id: string; readonly module: string }[];
  };
  const plugins = [built(new Map(entryPoints().map(({ id, module }) => [id, module])))];
  const { outputFiles = [] } = await bundle({ write: false, outdir: samples, plugins, ...options });
  for (const { path, text } of outputFiles) files.set(path.replaceAll('\\', '/').split('/').at(-1) ?? '', text);
}

/** The other way round than in the samples: here React keeps the arrays of the flow, and Vue applies its changes. */
const otherReact = `
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
const first = [{ id: 'plan', position: { x: 0, y: 0 }, data: { label: 'Plan' } },
  { id: 'build', position: { x: 250, y: 100 }, data: { label: 'Build' } }];
function Editor() {
  const [nodes, setNodes] = useState(first);
  const [shown, setShown] = useState(true);
  const [events, setEvents] = useState(0);
  return <>
    <button onClick={() => setNodes(first)}>Reset</button>
    <button onClick={() => setShown(!shown)}>Out or in</button>
    <output>{Math.round(nodes[0].position.x)}</output><i>{events}</i>
    {shown && <wire-loom-element className={shown + events} fitView nodes={nodes.map((node) => ({ ...node }))}
      onnodesChange={({ detail }) => { setNodes(detail); setEvents((now) => now + 1); }} />}
  </>;
}
createRoot(document.getElementById('app')).render(<StrictMode><Editor /></StrictMode>);`;

const otherVue = `
import { applyNodeChanges } from '@wireloom/kernel';
import { createApp, shallowRef, ref } from 'vue';
const first = [{ id: 'plan', position: { x: 0, y: 0 }, data: { label: 'Plan' } },
  { id: 'build', position: { x: 250, y: 100 }, data: { label: 'Build' } }];
const app = createApp({
  setup() {
    const nodes = shallowRef(first);
    const [shown, events] = [ref(true), ref(0)];
    const change = ({ detail }) => { nodes.value = applyNodeChanges(nodes.value, detail); events.value++; };
    return { nodes, shown, events, change, reset: () => (nodes.value = first) };
  },
  template: \`<button @click="reset">Reset</button><button @click="shown = !shown">Out or in</button>
    <output>{{ Math.round(nodes[0].position.x) }}</output><i>{{ events }}</i>
    <wire-loom-element v-if="shown" :class="'c' + events" controlled fit-view :nodes.prop="nodes" @nodeChanges="change" />\`,
});
app.config.compilerOptions.isCustomElement = (tag) => tag === 'wire-loom-element';
app.mount('#app');`;

/** A page for a host that renders into `#app`. */
const hostPage = (script: string): string => `<!doctype html>
<html lang="en">
  <head>
    <title>A host</title>
    <link rel="stylesheet" href="flow-element.css" />
    <link rel="stylesheet" href="plain-host.css" />
    <script type="module" src="flow-element.js"></script>
    <script type="module" src="${script}"></script>
  </head>
  <body><div id="app"></div></body>
</html>`;

/** A page whose host is written here. */
async function inline(name: string, contents: string, options: BuildOptions = {}): Promise<void> {
  const stdin = { contents, loader: 'jsx' as const, resolveDir: samples, sourcefile: name };
  await add({ stdin, jsx: 'automatic', entryNames: name, ...options });
  files.set(`${name}.html`, hostPage(`${name}.js`));
}

test.beforeAll(async () => {
  // The packages are linked and bundled three times, on a machine that may be busy.
  test.setTimeout(120_000);
  await add({ entryPoints: [`${samples}flow-element.js`] });
  await add({ entryPoints: [`${samples}react-host.jsx`], jsx: 'automatic' });
  await add({ entryPoints: [`${samples}vue-host.js`], alias: { vue: 'vue/dist/vue.esm-browser.prod.js' } });
  await inline('other-react', otherReact);
  await inline('other-vue', otherVue, { alias: { vue: 'vue/dist/vue.esm-browser.prod.js' } });
  for (const name of ['plain-host.html', 'plain-host.css', 'plain-host.js']) files.set(name, sample(name));
  files.set('react-host.html', hostPage('react-host.js'));
  files.set('vue-host.html', hostPage('vue-host.js'));
});

const TYPES: Readonly<Record<string, string>> = { html: 'text/html', js: 'text/javascript', css: 'text/css' };

/** Serves the pages at `/host/…`, and opens one. */
async function visit(page: Page, name: string, headers: Record<string, string> = {}): Promise<void> {
  const context: BrowserContext = page.context();
  await context.route('**/host/*', (route) => {
    const file = new URL(route.request().url()).pathname.split('/').at(-1) ?? '';
    const body = files.get(file);
    if (body === undefined) return route.fulfill({ status: 404 });
    return route.fulfill({ body, contentType: TYPES[file.split('.').at(-1) ?? ''] ?? '', headers });
  });
  await page.goto(`/host/${name}`);
  await ready(page);
}

/** Waits for the two nodes every host starts with, and for the viewport that shows them. */
async function ready(page: Page): Promise<void> {
  await expect(nodes(page)).toHaveCount(2);
  await expect(page.locator('.angular-flow__handle')).toHaveCount(4);
  await expect(page.locator('.angular-flow__viewport')).not.toHaveAttribute('style', /scale\(1\)/);
  await painted(page);
}

const output = (page: Page) => page.locator('output');

/** Drags a node by a distance on the screen, at its upper left corner: there is no text and no handle. */
async function move(page: Page, id: string, by: { x: number; y: number }): Promise<void> {
  const box = await node(page, id).boundingBox();
  if (!box) throw new Error('not on the page');
  const at = { x: box.x + 12, y: box.y + 4 };
  await drag(page, at, { x: at.x + by.x, y: at.y + by.y });
}

/** What every host does: an edit goes out, new state comes in, and a connection is made between two nodes of the host. */
async function edit(page: Page): Promise<void> {
  const before = await node(page, 'plan').boundingBox();
  await move(page, 'plan', { x: -60, y: 40 });
  await expect(output(page)).toContainText(/the first at -\d+/);
  const after = await node(page, 'plan').boundingBox();
  expect((after?.x ?? 0) - (before?.x ?? 0)).toBeLessThan(-40);

  await page.getByRole('button', { name: 'Add a task' }).click();
  await expect(nodes(page)).toHaveCount(3);
  await expect(node(page, 'task-2')).toContainText('task-2');
  await expect(output(page)).toContainText('3 nodes');
  // The state that came in has the edit in it.
  expect(await node(page, 'plan').boundingBox()).toEqual(after);

  await page.getByRole('button', { name: 'Show all' }).click();
  await painted(page);
  const count = await edges(page).count();
  await drag(
    page,
    await center(handle(node(page, 'plan'), 'right')),
    await center(handle(node(page, 'task-2'), 'left')),
  );
  await expect(edges(page)).toHaveCount(count + 1);
}

for (const host of ['plain-host', 'react-host', 'vue-host']) {
  test(`${host}: an edit goes out, new state comes in, and the nodes of the host connect`, async ({ page }) => {
    await visit(page, `${host}.html`);
    await edit(page);
  });
}

for (const host of ['other-react', 'other-vue']) {
  test(`${host}: takes an edit back, settles, and takes the element out and in`, async ({ page }) => {
    await visit(page, `${host}.html`);
    const before = await node(page, 'plan').boundingBox();
    await move(page, 'plan', { x: -60, y: 40 });
    await expect(output(page)).toHaveText(/^-\d+$/);
    // An answer to an event is no new event, so the count comes to a stand.
    const count = () => page.locator('i').textContent();
    await expect
      .poll(async () => {
        const start = await count();
        for (let frames = 0; frames < 10; frames += 2) await painted(page);
        return (await count()) === start;
      })
      .toBe(true);
    expect(Number(await count())).toBeLessThan(25);

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(output(page)).toHaveText('0');
    await expect.poll(() => node(page, 'plan').boundingBox()).toEqual(before);

    await page.getByRole('button', { name: 'Out or in' }).click();
    await expect(page.locator('wire-loom')).toHaveCount(0);
    await page.getByRole('button', { name: 'Out or in' }).click();
    await ready(page);
    await move(page, 'plan', { x: -60, y: 40 });
    await expect(output(page)).toHaveText(/^-\d+$/);
  });
}

test('plain-host: may set properties and listen before the element is defined', async ({ page }) => {
  // The module of the element comes when the host is through.
  files.set('late-host.js', `${sample('plain-host.js')}\nsetTimeout(() => import('./flow-element.js'), 100);`);
  const html = sample('plain-host.html').replace('src="plain-host.js"', 'src="late-host.js"');
  files.set('late-host.html', html.replace(/.*src="flow-element\.js".*\n/, ''));
  await visit(page, 'late-host.html');
  await edit(page);
});

test('react-on-a-server: hydrates in silence, and then starts the element with its properties', async ({ page }) => {
  await inline(
    'hydrated',
    `import { hydrateRoot } from 'react-dom/client';
    import { Flow } from './react-on-a-server.jsx';
    const nodes = [{ id: 'plan', position: { x: 0, y: 0 }, data: { label: 'Plan' } },
      { id: 'build', position: { x: 250, y: 100 }, data: { label: 'Build' } }];
    const heard = ({ detail }) => { document.title = String(Math.round(detail[0].position.x)); };
    hydrateRoot(document.getElementById('app'), <Flow fitView nodes={nodes} onnodesChange={heard} />);`,
    { external: ['./flow-element.js'] },
  );
  const html = hostPage('hydrated.js').replace(/.*src="flow-element\.js".*\n/, '');
  files.set('hydrated.html', html.replace('<div id="app">', '<div id="app"><div style="height:400px"></div>'));
  await visit(page, 'hydrated.html');
  await move(page, 'plan', { x: -60, y: 40 });
  await expect(page).toHaveTitle(/^-\d+$/);
});

test('on a server, importing the package and defining the element does nothing', async () => {
  const contents = `
    import { defineWireloomElement } from '@wireloom/elements';
    defineWireloomElement();
    globalThis.wireloomOnServer = [typeof document, typeof customElements, typeof defineWireloomElement];`;
  await add({ stdin: { contents, resolveDir: samples }, entryNames: 'server', format: 'iife' });
  // The test runs in Node, which has no DOM either.
  runInThisContext(files.get('server.js') ?? '');
  expect((globalThis as { wireloomOnServer?: string[] }).wireloomOnServer).toEqual([
    'undefined',
    'undefined',
    'function',
  ]);
});

test.describe('under a Content-Security-Policy', () => {
  const strict = "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self'";

  test('it works in silence with the policy of the guide', async ({ page }) => {
    await visit(page, 'plain-host.html', { 'content-security-policy': `${strict}; style-src-attr 'unsafe-inline'` });
    await edit(page);
  });

  test('without its last part, the style attributes of the kit are refused and nothing else', async ({ browser }) => {
    // Not the page of the test, which has to be silent.
    const page = await browser.newPage();
    const refused: string[] = [];
    await page.exposeFunction('refused', (directive: string) => refused.push(directive));
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) => {
        (window as unknown as { refused(directive: string): void }).refused(effectiveDirective);
      });
    });
    await visit(page, 'plain-host.html', { 'content-security-policy': strict });
    await edit(page);
    // The policy is in force in this browser.
    await page.evaluate(() => {
      document.body.setAttribute('style', 'color: red');
    });
    await expect.poll(() => refused.length).toBeGreaterThan(0);
    expect([...new Set(refused)]).toEqual(['style-src-attr']);
    await page.close();
  });
});

test('the example: a change inside a node of the host goes out, and a node added by the host comes in', async ({
  page,
}) => {
  await open(page, 'elements-plain-host');
  await expect(output(page)).toHaveText('1 of 3 tasks done, 2 edges');
  const build = page.getByRole('checkbox', { name: 'Build' });
  await build.click();
  await expect(build).toBeChecked();
  await expect(output(page)).toHaveText('2 of 3 tasks done, 2 edges');
  await page.getByRole('button', { name: 'Add a task' }).click();
  await expect(nodes(page)).toHaveCount(4);
  await expect(output(page)).toHaveText('2 of 4 tasks done, 2 edges');
});
