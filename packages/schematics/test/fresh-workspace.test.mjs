// The real `ng add`, `ng generate` and `ng update` of the installed CLI, on a workspace `ng new` has just
// written into a temporary directory: then the application is built, linted and opened in a browser.
// No network: nothing is installed, the workspace borrows the node_modules of the repository and gets the
// packages of the library from dist. Needs `pnpm build:libs`.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { after, before, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { chromium } from 'playwright';
import base from '../../../tools/lint/config.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const temporary = mkdtempSync(join(tmpdir(), 'wireloom-ng-'));
const app = join(temporary, 'app');
const links = [];

const read = (path) => readFileSync(join(app, path), 'utf8');

/**
 * `ng new` itself refuses to run here: the CLI finds the angular.json above its own files. So the schematic
 * it would run is run the way it runs it, with the devkit the CLI brings.
 */
async function ngNew() {
  const cli = createRequire(realpathSync(join(root, 'node_modules/@angular/cli/package.json')));
  const { NodeWorkflow } = cli('@angular-devkit/schematics/tools');
  const { schema } = cli('@angular-devkit/core');
  const workflow = new NodeWorkflow(temporary, {
    resolvePaths: [join(cli.resolve('./package.json'), '..')],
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
          style: 'scss',
          packageManager: 'npm',
          createApplication: true,
          aiConfig: ['none'],
        },
      })
      .subscribe({ complete, error });
  });
}

/** Runs the installed CLI in the workspace. */
function ng(args, cwd = app) {
  const cli = join(root, 'node_modules/@angular/cli/bin/ng.js');
  const result = spawnSync(process.execPath, [cli, ...args.split(' ')], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NG_CLI_ANALYTICS: 'false', NG_DISABLE_VERSION_CHECK: '1', CI: '1' },
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

function succeed(args, cwd) {
  const { status, output } = ng(args, cwd);
  assert.equal(status, 0, `ng ${args}\n${output}`);
  return output;
}

/** Every package of the repository, linked; the library itself as copies of what was built. */
function borrowNodeModules() {
  const link = (from, to) => {
    symlinkSync(from, to, 'junction');
    links.push(to);
  };
  const source = join(root, 'node_modules');
  mkdirSync(join(app, 'node_modules/@wireloom'), { recursive: true });
  for (const name of readdirSync(source)) {
    if (name.startsWith('.') || name === '@wireloom') continue;
    if (!name.startsWith('@')) {
      link(join(source, name), join(app, 'node_modules', name));
      continue;
    }
    mkdirSync(join(app, 'node_modules', name));
    for (const child of readdirSync(join(source, name))) {
      link(join(source, name, child), join(app, 'node_modules', name, child));
    }
  }
  for (const name of ['kernel', 'primitives', 'core']) {
    cpSync(join(root, 'dist', name), join(app, 'node_modules/@wireloom', name), { recursive: true });
  }
}

/** Every file of the workspace that is not a package or a build. */
function sources(directory = '') {
  return readdirSync(join(app, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = directory ? `${directory}/${entry.name}` : entry.name;
    if (['node_modules', 'dist', '.angular'].includes(entry.name)) return [];
    return entry.isDirectory() ? sources(path) : [path];
  });
}
const snapshot = () => Object.fromEntries(sources().map((path) => [path, read(path)]));

const GENERATED = [
  'src/app/flow/flow.ts',
  'src/app/board/board.ts',
  'src/app/task/task.ts',
  'src/app/button-edge/button-edge.ts',
  'src/app/add-node/add-node.ts',
  'src/app/flow/detail/detail.ts',
];

/** An application that shows everything that was generated, as the messages of the generators say. */
const APP = `import { Component, signal } from '@angular/core';
import { Wireloom, provideFlowGesture, type Edge, type Node } from '@wireloom/core';
import { AddNode } from './add-node/add-node';
import { Board } from './board/board';
import { ButtonEdge } from './button-edge/button-edge';
import { Flow } from './flow/flow';
import { Task } from './task/task';

@Component({
  selector: 'app-root',
  imports: [Board, Flow, Wireloom],
  providers: [provideFlowGesture(AddNode)],
  template: \`
    <app-flow />
    <app-board />
    <div id="custom" style="height: 500px">
      <wire-loom [(nodes)]="nodes" [(edges)]="edges" [nodeTypes]="nodeTypes" [edgeTypes]="edgeTypes" />
    </div>
  \`,
})
export class App {
  protected readonly nodeTypes = { task: Task };
  protected readonly edgeTypes = { 'button-edge': ButtonEdge };
  protected readonly nodes = signal<Node[]>([
    { id: 'a', type: 'task', position: { x: 0, y: 0 }, data: { label: 'Write' } },
    { id: 'b', type: 'task', position: { x: 0, y: 220 }, data: { label: 'Review' } },
  ]);
  protected readonly edges = signal<Edge[]>([
    { id: 'a-b', type: 'button-edge', source: 'a', target: 'b' },
  ]);
}
`;

before(async () => {
  await ngNew();
  borrowNodeModules();
});

after(() => {
  // The links first, one by one: nothing that removes the workspace may walk into the repository.
  for (const link of links) unlinkSync(link);
  rmSync(temporary, { recursive: true, force: true, maxRetries: 5 });
});

it('ships the schematics with the core package', () => {
  const manifest = JSON.parse(read('node_modules/@wireloom/core/package.json'));
  assert.equal(manifest.schematics, './schematics/collection.json');
  assert.deepEqual(manifest['ng-add'], { save: 'dependencies' });
  assert.deepEqual(manifest['ng-update'], { migrations: './schematics/migrations.json' });
});

it('ng add writes nothing in a dry run, then sets the workspace up, and twice is once', () => {
  const fresh = snapshot();
  assert.match(succeed('add @wireloom/core --starter=data-driven --skip-install --dry-run'), /flow\.ts/);
  assert.deepEqual(snapshot(), fresh);

  const output = succeed('add @wireloom/core --starter=data-driven --skip-install');
  assert.match(output, /Wireloom: added @wireloom\/core to package\.json; registered/);
  assert.ok(JSON.parse(read('package.json')).dependencies['@wireloom/core']);
  const { build } = JSON.parse(read('angular.json')).projects.app.architect;
  assert.deepEqual(build.options.styles, ['@wireloom/core/styles/style.css', 'src/styles.scss']);
  assert.ok(existsSync(join(app, 'src/app/flow/flow.ts')));

  const set = snapshot();
  assert.match(succeed('add @wireloom/core --starter=data-driven'), /nothing was changed/);
  assert.deepEqual(snapshot(), set);
});

it('ng generate makes a flow, a node, an edge and a gesture, and overwrites nothing', () => {
  succeed('generate @wireloom/core:flow board --mode=declarative --skip-install');
  succeed('generate @wireloom/core:node task');
  succeed('generate @wireloom/core:edge button-edge');
  succeed('generate @wireloom/core:gesture add-node');
  succeed('generate @wireloom/core:node detail', join(app, 'src/app/flow'));
  for (const file of GENERATED) assert.ok(existsSync(join(app, file)), file);

  writeFileSync(join(app, 'src/app/mine.ts'), '');
  mkdirSync(join(app, 'src/app/kept'));
  writeFileSync(join(app, 'src/app/kept/kept.ts'), '// mine\n');
  const again = ng('generate @wireloom/core:node kept');
  assert.notEqual(again.status, 0);
  assert.match(again.output, /already exists/);
  assert.equal(read('src/app/kept/kept.ts'), '// mine\n');
  rmSync(join(app, 'src/app/kept'), { recursive: true });
  rmSync(join(app, 'src/app/mine.ts'));
});

/**
 * `ng update` first asks the package manager whether every dependency is installed, which borrowed packages
 * are not. So it gets a workspace of its own, with the built package and nothing it depends on.
 */
it('ng update finds the migrations of the package, and there are none yet', () => {
  const bare = join(temporary, 'bare');
  const core = join(bare, 'node_modules/@wireloom/core');
  const manifest = JSON.parse(read('node_modules/@wireloom/core/package.json'));
  delete manifest.dependencies;
  delete manifest.peerDependencies;
  cpSync(join(root, 'dist/core/schematics'), join(core, 'schematics'), { recursive: true });
  writeFileSync(join(core, 'package.json'), JSON.stringify(manifest));
  writeFileSync(join(bare, 'angular.json'), '{ "version": 1, "projects": {} }\n');
  const own = JSON.stringify({ name: 'bare', dependencies: { '@wireloom/core': manifest.version } });
  writeFileSync(join(bare, 'package.json'), own);

  succeed('update @wireloom/core --migrate-only --from=0.0.0 --to=0.0.1 --allow-dirty', bare);
  assert.equal(readFileSync(join(bare, 'package.json'), 'utf8'), own);
});

it('passes the lint rules of this repository unchanged', async () => {
  const eslint = new ESLint({
    cwd: app,
    overrideConfigFile: true,
    baseConfig: [
      ...base,
      {
        files: ['**/*.ts'],
        languageOptions: { parserOptions: { project: './tsconfig.app.json', tsconfigRootDir: app } },
      },
    ],
  });
  const results = await eslint.lintFiles(GENERATED);
  assert.equal(results.length, GENERATED.length);
  const problems = results.flatMap((result) =>
    result.messages.map((message) => `${result.filePath}:${message.line} ${message.ruleId} ${message.message}`),
  );
  assert.deepEqual(problems, []);
});

/** Serves a built application on a free port for as long as `use` runs. */
async function serving(directory, use) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((request, response) => {
    const path = join(app, directory, new URL(request.url, 'http://localhost').pathname);
    const file = extname(path) && existsSync(path) ? path : join(app, directory, 'index.html');
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
  });
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  try {
    await use(`http://127.0.0.1:${server.address().port}/`);
  } finally {
    server.close();
  }
}

/** Every generated part, used as a person would. */
async function tryOut(page, url) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto(url);
  await page.locator('app-flow .angular-flow__node').nth(1).waitFor();
  await page.locator('app-board .wl-node').nth(1).waitFor();
  await page.locator('app-board .wl-edge path').waitFor({ state: 'attached' });

  const custom = page.locator('#custom');
  await custom.locator('app-task input').first().fill('Draft');
  assert.equal(await custom.locator('app-task input').first().inputValue(), 'Draft');

  await custom.getByRole('button', { name: 'Remove this edge' }).click();
  await custom.locator('.angular-flow__edge').waitFor({ state: 'detached' });

  // The gesture: Alt and a drag on the pane.
  await custom.scrollIntoViewIfNeeded();
  const box = await custom.boundingBox();
  await page.keyboard.down('Alt');
  await page.mouse.move(box.x + box.width - 300, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 250, box.y + 150, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await custom.locator('.angular-flow__node').nth(2).waitFor();
  assert.deepEqual(errors, []);
}

it('builds for production with and without server rendering, and the flows work', async () => {
  writeFileSync(join(app, 'src/app/app.ts'), APP);
  // The page of `ng new` is replaced by the template above, and its test with it.
  succeed('build');
  const prerendered = read('dist/app/browser/index.html');
  assert.match(prerendered, /angular-flow__node/);
  assert.match(prerendered, /wl-node/);

  const workspace = JSON.parse(read('angular.json'));
  const { options } = workspace.projects.app.architect.build;
  for (const key of ['server', 'ssr', 'outputMode']) delete options[key];
  writeFileSync(join(app, 'angular.json'), JSON.stringify(workspace, null, 2));
  succeed('build --output-path=dist/client');
  assert.doesNotMatch(read('dist/client/browser/index.html'), /angular-flow__node/);

  const browser = await chromium.launch();
  try {
    for (const directory of ['dist/app/browser', 'dist/client/browser']) {
      await serving(directory, async (url) => {
        const page = await browser.newPage();
        page.setDefaultTimeout(10_000);
        await tryOut(page, url);
        await page.close();
      });
    }
  } finally {
    await browser.close();
  }
});
