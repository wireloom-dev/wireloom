// The release, rehearsed: pack the packages, check the tarballs, write a new Angular application outside of the
// repository, `ng add` the library there, render a flow on the server and hydrate it in Chromium, and resolve
// every entry point of every package.
//
//   pnpm build:libs && node tools/build/rehearse.mjs [--angular=22.2.0] [--keep=<directory>]
//
// The packages of the library come from a registry on 127.0.0.1 that serves the tarballs, so no name of theirs
// leaves this computer: npm's log of the run is searched for that at the end. The other packages of the
// application come from the public registry, or from the cache of npm in dist/release.
/* global window, document -- of the page, in `page.evaluate` */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { createServer as createSocket } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkTarballs, readTarball } from './check-tarballs.mjs';
import { npmCli, npmEnvironment, packAll, RELEASE } from './pack.mjs';
import { root } from './run.mjs';

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const repository = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const pinned = { ...repository.devDependencies, ...repository.dependencies };
const angular = option('angular') ?? pinned['@angular/core'];
/** The CLI and the builder have patch versions of their own. */
const tooling = angular === pinned['@angular/core'] ? pinned['@angular/cli'] : `~${angular.replace(/\d+$/, '0')}`;

const keep = option('keep');
const temporary = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'wireloom-release-'));
const app = join(temporary, 'app');
const logs = join(temporary, 'npm-logs');

/**
 * Entry points for which a package of somebody else wants a newer Angular than we do, and the package. Below that
 * version the entry point is left out, and the rehearsal says so.
 */
const NEWER = [{ entry: '@wireloom/plugins/a2ui', needs: '@a2ui/angular', from: '22.2.3' }];
const tooNew = NEWER.filter(({ from }) => angular.localeCompare(from, 'en', { numeric: true }) < 0);

const step = (text) => console.log(`rehearsal: ${text}`);

/** The registry of the tarballs, as much of one as `npm` and `ng add` ask for. */
async function serveRegistry(packed) {
  const asked = new Set();
  const packages = new Map();
  for (const entry of packed) {
    const bytes = readFileSync(entry.file);
    const manifest = JSON.parse(readTarball(entry.file).get('package.json').toString('utf8'));
    packages.set(entry.name, { ...entry, bytes, manifest });
  }
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://registry').pathname).slice(1);
    const tarball = [...packages.values()].find((entry) => path === `-/${entry.pkg}.tgz`);
    if (tarball) {
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      response.end(tarball.bytes);
      return;
    }
    const entry = packages.get(path);
    if (!entry) {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end('{"error":"Not found"}');
      return;
    }
    asked.add(entry.name);
    const { name, version, bytes, manifest, pkg } = entry;
    const dist = {
      tarball: `http://${request.headers.host}/-/${pkg}.tgz`,
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
      shasum: createHash('sha1').update(bytes).digest('hex'),
    };
    response.writeHead(200, { 'content-type': 'application/json' });
    const versions = { [version]: { ...manifest, dist } };
    response.end(JSON.stringify({ name, 'dist-tags': { latest: version }, versions }));
  });
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  return { server, asked, url: `http://127.0.0.1:${server.address().port}/` };
}

/** Runs a Node program and resolves to its output; the registry of this process goes on answering. */
function node(script, args, { cwd = app, env }) {
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, [script, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output.push(chunk));
    child.on('error', failed);
    child.on('close', (status) => {
      const text = Buffer.concat(output).toString('utf8');
      if (status === 0) done(text);
      else failed(new Error(`${args.join(' ')} exited with ${status}\n${text}`));
    });
  });
}

/** `ng new` refuses to run below a workspace, so the schematic it runs is run the way it runs it. */
async function ngNew() {
  const cli = createRequire(realpathSync(join(root, 'node_modules/@angular/cli/package.json')));
  const { NodeWorkflow } = cli('@angular-devkit/schematics/tools');
  const { schema } = cli('@angular-devkit/core');
  const workflow = new NodeWorkflow(temporary, {
    resolvePaths: [dirname(cli.resolve('./package.json'))],
    schemaValidation: true,
  });
  workflow.registry.addPostTransform(schema.transforms.addUndefinedDefaults);
  await new Promise((complete, error) => {
    workflow
      .execute({
        collection: '@schematics/angular',
        schematic: 'ng-new',
        options: {
          name: 'app',
          version: cli('./package.json').version,
          directory: 'app',
          skipInstall: true,
          skipGit: true,
          ssr: true,
          style: 'css',
          packageManager: 'npm',
          createApplication: true,
          aiConfig: ['none'],
        },
      })
      .subscribe({ complete, error });
  });
}

const readJson = (path) => JSON.parse(readFileSync(join(app, path), 'utf8'));
const write = (path, text) => writeFileSync(join(app, path), text);
const writeJson = (path, value) => write(path, `${JSON.stringify(value, null, 2)}\n`);

/** The Angular of this rehearsal, and server rendering for every request instead of at build time. */
function prepare() {
  const manifest = readJson('package.json');
  for (const section of ['dependencies', 'devDependencies']) {
    for (const name of Object.keys(manifest[section])) {
      if (/^@angular\/(cli|build|ssr)$/.test(name)) manifest[section][name] = tooling;
      else if (name.startsWith('@angular/')) manifest[section][name] = angular;
    }
  }
  writeJson('package.json', manifest);
  const workspace = readJson('angular.json');
  workspace.projects.app.architect.build.options.security = { allowedHosts: ['127.0.0.1', 'localhost'] };
  writeJson('angular.json', workspace);
  write(
    'src/app/app.routes.server.ts',
    `import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [{ path: '**', renderMode: RenderMode.Server }];
`,
  );
}

/**
 * The starter flow of `ng add`, and one whose nodes declare their size and handles: only then can the server
 * draw the edges, as with React Flow.
 */
const APP = `import { Component } from '@angular/core';
import { Position, Wireloom, type Edge, type Node } from '@wireloom/core';
import { Flow } from './flow/flow';

const handles = [
  { type: 'target' as const, position: Position.Top, x: 72, y: -3, width: 6, height: 6 },
  { type: 'source' as const, position: Position.Bottom, x: 72, y: 37, width: 6, height: 6 },
];

@Component({
  selector: 'app-root',
  imports: [Flow, Wireloom],
  template: \`
    <app-flow />
    <div id="sized" style="height: 300px">
      <wire-loom [nodes]="nodes" [edges]="edges" [width]="600" [height]="300" />
    </div>
  \`,
})
export class App {
  protected readonly nodes: Node[] = [
    { id: 'a', position: { x: 0, y: 0 }, data: { label: 'A' }, width: 150, height: 40, handles },
    { id: 'b', position: { x: 0, y: 120 }, data: { label: 'B' }, width: 150, height: 40, handles },
  ];
  protected readonly edges: Edge[] = [{ id: 'a-b', source: 'a', target: 'b' }];
}
`;

/** Every entry point an installed package declares, as specifiers; the stylesheets apart. */
function entryPointsOf(names) {
  const scripts = [];
  const styles = [];
  for (const name of names) {
    const directory = join(app, 'node_modules', name);
    const manifest = readJson(`node_modules/${name}/package.json`);
    for (const subpath of Object.keys(manifest.exports)) {
      if (subpath === './package.json' || subpath === './*.css') continue;
      const specifier = `${name}${subpath.slice(1)}`;
      if (!subpath.includes('*')) scripts.push(specifier);
      else {
        const folder = join(directory, subpath.slice(2, subpath.indexOf('*')));
        for (const file of readdirSync(folder)) if (file.endsWith('.css')) styles.push(specifier.replace('*', file));
      }
    }
  }
  return { scripts, styles };
}

/** Types, bundling and Node itself resolve every entry point of every package. */
async function resolveEverything(packed, env) {
  const extensions = packed.filter((entry) => !['kernel', 'primitives', 'core'].includes(entry.pkg));
  // What an extension wants from the application, from its own manifest: a list here would miss the next one.
  const present = readJson('package.json').dependencies;
  const asked = extensions.flatMap(({ file }) =>
    Object.keys(JSON.parse(readTarball(file).get('package.json').toString('utf8')).peerDependencies ?? {}),
  );
  const peers = [...new Set(asked)]
    .filter(
      (name) => !name.startsWith('@wireloom/') && !(name in present) && !tooNew.some(({ needs }) => needs === name),
    )
    .map((name) => {
      const version = name.startsWith('@angular/') ? angular : pinned[name];
      assert.ok(version, `${name} has a version in the package.json of the repository`);
      return `${name}@${version}`;
    });
  const wanted = extensions.map((entry) => `${entry.name}@${entry.version}`);
  await node(npmCli(), ['install', ...wanted, ...peers], { env });
  const { scripts: every, styles } = entryPointsOf(packed.map((entry) => entry.name));
  const scripts = every.filter((specifier) => !tooNew.some(({ entry }) => entry === specifier));
  assert.equal(scripts.length, every.length - tooNew.length, 'what is left out is there');
  for (const { entry, needs, from } of tooNew) step(`left out ${entry}: ${needs} needs Angular ${from}`);
  const imports = scripts.map((specifier, index) => `export * as entry${index} from '${specifier}';`).join('\n');
  write('src/entry-points.ts', `${imports}\n`);
  writeJson('tsconfig.entry-points.json', {
    extends: './tsconfig.app.json',
    compilerOptions: { noEmit: true, skipLibCheck: false, types: [] },
    include: [],
    files: ['src/entry-points.ts'],
  });
  const tsc = join(app, 'node_modules/typescript/bin/tsc');
  const problems = await node(tsc, ['-p', 'tsconfig.entry-points.json'], { env }).catch((error) => error.message);
  const ours = problems.split('\n').filter((line) => /@wireloom|src\/entry-points/.test(line));
  // Reported at the end, so one broken declaration does not hide what else is wrong.

  write('entry-points.css', styles.map((specifier) => `@import '${specifier}';`).join('\n'));
  write(
    'bundle.mjs',
    `import { build } from 'esbuild';
const options = { bundle: true, write: false, format: 'esm', logLevel: 'error', outdir: 'out' };
await build({ ...options, entryPoints: ['src/entry-points.ts', 'entry-points.css'] });
await import('@wireloom/kernel');
`,
  );
  await node(join(app, 'bundle.mjs'), [], { env });
  step(`resolved ${scripts.length} entry points and ${styles.length} stylesheets`);
  return ours.map((line) => line.trim());
}

const freePort = () =>
  new Promise((done) => {
    const socket = createSocket().listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(() => done(port));
    });
  });

/** The built server of the application for as long as `use` runs. */
async function serving(output, env, use) {
  const port = await freePort();
  const child = spawn(process.execPath, [join(app, output, 'server/server.mjs')], {
    cwd: app,
    env: { ...env, PORT: String(port), NG_ALLOWED_HOSTS: '127.0.0.1,localhost' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output_ = [];
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => output_.push(chunk));
  const url = `http://127.0.0.1:${port}/`;
  try {
    for (let attempt = 0; ; attempt++) {
      if (
        await fetch(url).then(
          (response) => response.ok,
          () => false,
        )
      )
        break;
      if (attempt > 100) throw new Error(`the server did not answer\n${Buffer.concat(output_)}`);
      await new Promise((done) => setTimeout(done, 100));
    }
    await use(url);
  } finally {
    child.kill();
  }
}

/** The server sends the flow; the browser keeps those very elements and makes them work. */
async function hydrate(browser, url, development) {
  const html = await (await fetch(url)).text();
  assert.match(html, /ng-server-context="ssr"/);
  assert.equal(html.match(/class="[^"]*\bangular-flow__node\b/g)?.length, 4, 'four nodes in the HTML of the server');
  const paths = html.match(/class="[^"]*\bangular-flow__edge-path\b/g)?.length;
  assert.equal(paths, 1, 'the edge between the nodes of a declared size is in the HTML of the server');

  const page = await browser.newPage();
  page.setDefaultTimeout(15_000);
  const errors = [];
  const messages = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    messages.push(message.text());
    if (message.type() === 'error' || /NG0\d+/.test(message.text())) errors.push(message.text());
  });
  // The scripts wait until the elements of the server are marked.
  let release;
  const marked = new Promise((done) => (release = done));
  await page.route('**/*.js', async (route) => {
    await marked;
    await route.continue();
  });
  await page.goto(url, { waitUntil: 'commit' });
  const nodes = page.locator('.angular-flow__node');
  await nodes.nth(3).waitFor();
  await page.locator('#sized .angular-flow__edge-path').waitFor({ state: 'attached' });
  await page.evaluate(() => {
    window.sent = [...document.querySelectorAll('.angular-flow__node, .angular-flow__edge')];
  });
  release();
  await page.waitForFunction(() => !document.querySelector('[ngh]') && document.querySelector('[ng-version]'));
  await page.waitForLoadState('networkidle');
  // Measured in the browser, the starter flow draws its edge too.
  await page.locator('app-flow .angular-flow__edge-path').waitFor({ state: 'attached' });

  const first = nodes.first();
  const before = await first.boundingBox();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  const after = await first.boundingBox();
  assert.ok(after.x - before.x > 40, `a node can be dragged: ${before.x} -> ${after.x}`);

  const kept = await page.evaluate(() => ({
    all: window.sent.every((element) => element.isConnected),
    sent: window.sent.length,
    now: document.querySelectorAll('.angular-flow__node, .angular-flow__edge').length,
  }));
  assert.deepEqual(kept, { all: true, sent: 5, now: 6 }, 'the elements of the server are the elements of the page');
  if (development) {
    const hydrated = messages.find((message) => message.includes('Angular hydrated'));
    assert.match(hydrated ?? '', /0 component\(s\) were skipped/, 'Angular says what it has hydrated');
  }
  assert.deepEqual(errors, []);
  await page.close();
}

/** Every line of the log of npm that asked for a package of the library asked the registry on this computer. */
function assertStayedHere() {
  const asked = readdirSync(logs)
    .flatMap((file) => readFileSync(join(logs, file), 'utf8').split('\n'))
    .filter((line) => / http .*https?:\/\//.test(line));
  assert.ok(asked.length > 0, 'npm wrote what it asked for');
  const out = asked.filter((line) => /wireloom/i.test(line) && !line.includes('http://127.0.0.1:'));
  assert.deepEqual(out, [], 'a name of the library was asked for outside of this computer');
}

async function rehearse() {
  step(`Angular ${angular}, in ${temporary}`);
  const packed = packAll();
  assert.deepEqual(checkTarballs(packed), []);
  step(`${packed.length} tarballs are in order`);

  mkdirSync(temporary, { recursive: true });
  rmSync(app, { recursive: true, force: true });
  rmSync(logs, { recursive: true, force: true });
  await ngNew();
  prepare();

  const registry = await serveRegistry(packed);
  const env = npmEnvironment(temporary, {
    // A cache of this run would download Angular each time; one that is kept could hold an older tarball of ours.
    npm_config_cache: join(RELEASE, 'npm/rehearsal', createHash('sha256').update(angular).digest('hex').slice(0, 8)),
    npm_config_logs_dir: logs,
    npm_config_logs_max: '1000',
    npm_config_loglevel: 'http',
    npm_config_noproxy: '127.0.0.1',
    'npm_config_@wireloom:registry': registry.url,
    NG_CLI_ANALYTICS: 'false',
    NG_DISABLE_VERSION_CHECK: '1',
    CI: '1',
  });
  // Also for what reads the file and not the environment. Set before anything runs npm in the application.
  write('.npmrc', `@wireloom:registry=${registry.url}\naudit=false\nfund=false\n`);
  try {
    step('installing the new application');
    await node(npmCli(), ['install'], { env });
    const ng = join(app, 'node_modules/@angular/cli/bin/ng.js');
    step('ng add @wireloom/core');
    await node(ng, ['add', '@wireloom/core', '--starter=data-driven', '--skip-confirmation'], { env });
    assert.ok(registry.asked.has('@wireloom/core'), 'ng add asked the registry of this computer');
    const { dependencies } = readJson('package.json');
    assert.ok(dependencies['@wireloom/core'], 'the dependency is listed');
    assert.ok(existsSync(join(app, 'src/app/flow/flow.ts')), 'the starter flow is there');
    write('src/app/app.ts', APP);
    rmSync(join(app, 'src/app/app.spec.ts'), { force: true });

    const browser = await chromium.launch();
    try {
      for (const development of [false, true]) {
        const output = `dist/${development ? 'development' : 'production'}`;
        const mode = development ? ['--configuration', 'development'] : [];
        step(`ng build ${mode.join(' ')}`);
        await node(ng, ['build', `--output-path=${output}`, ...mode], { env });
        await serving(output, env, (url) => hydrate(browser, url, development));
        step(`rendered on the server and hydrated (${development ? 'development' : 'production'})`);
      }
    } finally {
      await browser.close();
    }
    const types = await resolveEverything(packed, env);
    assertStayedHere();
    assert.deepEqual(types, [], 'the types of the packages');
    step('passed');
  } finally {
    registry.server.close();
  }
}

try {
  await rehearse();
} finally {
  if (!keep) rmSync(temporary, { recursive: true, force: true, maxRetries: 10 });
}
