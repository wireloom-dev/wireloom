// The built schematics on a tree in memory: the workspaces `ng new` does not make. What the CLI does with
// them is proven in fresh-workspace.test.mjs. Needs dist/core/schematics.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';

const require = createRequire(import.meta.url);
const built = fileURLToPath(new URL('../../../dist/core/schematics/', import.meta.url));
const collection = require(`${built}collection.json`);

/** A factory as the collection names it. */
function factory(name) {
  const [file, symbol] = collection.schematics[name].factory.split('#');
  return require(`${built}${file}`)[symbol];
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const application = (root, styles, extra = {}) => ({
  projectType: 'application',
  root,
  prefix: 'app',
  architect: { build: { options: styles === undefined ? {} : { styles }, ...extra } },
});

const workspace = (projects, files = {}) => ({
  'angular.json': json({ version: 1, projects }),
  'package.json': json({ name: 'w', dependencies: { zod: '1.0.0' } }),
  'node_modules/@wireloom/core/package.json': json({
    version: '1.2.3',
    dependencies: { '@wireloom/primitives': '1.2.3' },
  }),
  ...files,
});

/** Runs a schematic as the CLI does: the files change only when it returns. */
function run(name, options, files) {
  const after = new Map(Object.entries(files));
  const log = [];
  const tasks = [];
  const tree = {
    read: (path) => after.get(path) ?? null,
    exists: (path) => after.has(path),
    create(path, content) {
      assert.ok(!after.has(path), `${path} exists`);
      after.set(path, content);
    },
    overwrite(path, content) {
      assert.ok(after.has(path), `${path} is missing`);
      after.set(path, content);
    },
  };
  const context = {
    logger: { info: (message) => log.push(message), warn: (message) => log.push(message) },
    addTask: (task) => tasks.push(task.toConfiguration().name),
  };
  factory(name)(options)(tree, context);
  return { files: Object.fromEntries(after), log: log.join('\n'), tasks };
}

const read = (result, path) => JSON.parse(result.files[path]);
const styles = (result, project) => read(result, 'angular.json').projects[project].architect.build.options.styles;
const KIT = '@wireloom/core/styles/style.css';
const HEADLESS = '@wireloom/primitives/styles/primitives.css';

describe('ng add', () => {
  const several = workspace({
    shop: application('', ['src/styles.css']),
    admin: application('projects/admin', [{ input: 'projects/admin/src/styles.scss' }, 'theme.css'], {
      configurations: { production: {}, branded: { styles: ['brand.scss'] } },
    }),
    bare: application('projects/bare'),
    shared: { projectType: 'library', root: 'projects/shared' },
  });

  it('adds the dependency and registers the stylesheet in every application, and twice is once', () => {
    const first = run('ng-add', {}, several);
    assert.deepEqual(read(first, 'package.json').dependencies, { '@wireloom/core': '^1.2.3', zod: '1.0.0' });
    assert.deepEqual(styles(first, 'shop'), [KIT, 'src/styles.css']);
    assert.deepEqual(styles(first, 'admin'), [KIT, { input: 'projects/admin/src/styles.scss' }, 'theme.css']);
    assert.deepEqual(styles(first, 'bare'), [KIT]);
    const admin = read(first, 'angular.json').projects.admin.architect.build.configurations;
    assert.deepEqual(admin, { production: {}, branded: { styles: [KIT, 'brand.scss'] } });
    assert.match(first.log, /added @wireloom\/core to package\.json; registered .* for shop, admin, bare/);
    assert.deepEqual(first.tasks, ['node-package']);

    const second = run('ng-add', {}, first.files);
    assert.deepEqual(second.files, first.files);
    assert.deepEqual(second.tasks, []);
    assert.match(second.log, /nothing was changed/);
  });

  it('registers one project when told to, and respects an import in its stylesheet', () => {
    assert.equal(styles(run('ng-add', { project: 'admin' }, several), 'shop').length, 1);
    const files = { ...several, 'src/styles.css': "@import '@wireloom/core/styles/base.css';\n" };
    assert.deepEqual(styles(run('ng-add', {}, files), 'shop'), ['src/styles.css']);
  });

  it('keeps the indentation, the order of keys, the line ends and the final newline', () => {
    const source = JSON.stringify({ version: 1, z: 1, a: 2, projects: { p: application('', []) } }, null, '\t');
    const files = { ...workspace({}), 'angular.json': source.replaceAll('\n', '\r\n') };
    const written = run('ng-add', {}, files).files['angular.json'];
    assert.equal(
      written,
      files['angular.json'].replace('"styles": []', `"styles": [\r\n\t\t\t\t\t\t\t"${KIT}"\r\n\t\t\t\t\t\t]`),
    );
  });

  it('stops, and says what to add by hand, at a file it cannot keep', () => {
    const commented = { ...several, 'angular.json': `// mine\n${several['angular.json']}` };
    assert.throws(() => run('ng-add', {}, commented), /has comments.*not changed.*style\.css/s);
    const broken = { ...several, 'angular.json': '{' };
    assert.throws(() => run('ng-add', {}, broken), /cannot be read.*@import/s);
    const odd = workspace({ p: application('', 'src/styles.css') });
    assert.throws(() => run('ng-add', {}, odd), /not a list of files.*@import/s);
    const entry = workspace({ p: application('', [{ bundleName: 'x' }]) });
    assert.throws(() => run('ng-add', {}, entry), /not a list of files/);
    assert.throws(() => run('ng-add', { project: 'shared' }, several), /no build target.*by hand/s);
    assert.throws(() => run('ng-add', { project: 'nope' }, several), /no project "nope"/);
    assert.throws(() => run('ng-add', { starter: 'data-driven' }, several), /--project/);
  });

  it('reads a file with comments, and only refuses to write it', () => {
    const done = run('ng-add', {}, several).files;
    const source = `/* a */ ${done['angular.json'].replace('"version": 1,', '"version": 1, // the "format",')}`;
    const files = { ...done, 'angular.json': source.replace(/\n\}\n$/, ',\n}\n') };
    assert.deepEqual(run('ng-add', {}, files).files, files);
    const made = run('node', { project: 'shop', name: 'task' }, files);
    assert.ok(made.files['src/app/task/task.ts']);
  });

  it('brings the headless stylesheet and package with a declarative starter', () => {
    const files = workspace({ p: application('', [KIT]) });
    const result = run('ng-add', { starter: 'declarative', name: 'board', skipInstall: true }, files);
    assert.deepEqual(styles(result, 'p'), [HEADLESS, KIT]);
    assert.equal(read(result, 'package.json').dependencies['@wireloom/primitives'], '1.2.3');
    assert.match(result.files['src/app/board/board.ts'], /export class Board /);
    assert.deepEqual(result.tasks, []);

    const again = run('ng-add', { starter: 'declarative', name: 'board' }, result.files);
    assert.deepEqual(again.files, result.files);
    assert.match(again.log, /Kept src\/app\/board\/board\.ts/);
  });
});

describe('generators', () => {
  const files = workspace({
    shop: { ...application('', []), prefix: 'my-co' },
    other: { ...application('projects/other', []), sourceRoot: 'projects/other/code', prefix: '' },
  });

  it('take the project, its source root, its prefix, a path and a directory in the name', () => {
    const shop = run('edge', { project: 'shop', name: 'admin/buttonEdge' }, files);
    const source = shop.files['src/app/admin/button-edge/button-edge.ts'];
    assert.match(source, /selector: 'g\[myCoButtonEdge\]'/);
    assert.match(source, /export class ButtonEdge /);
    const other = run('node', { project: 'other', name: 'task' }, files);
    assert.match(other.files['projects/other/code/app/task/task.ts'], /selector: 'task'/);
    const placed = run('node', { project: 'shop', name: 'task', path: 'src/app/here', prefix: 'x' }, files);
    assert.match(placed.files['src/app/here/task/task.ts'], /selector: 'x-task'/);
  });

  it('never overwrite, and refuse names that cannot be a class', () => {
    const taken = { ...files, 'src/app/task/task.ts': 'mine' };
    assert.throws(() => run('node', { project: 'shop', name: 'task' }, taken), /already exists/);
    for (const name of ['1st', 'a b!', '../task', 'node', 'handle']) {
      assert.throws(() => run('node', { project: 'shop', name }, files), Error, name);
    }
    assert.throws(() => run('gesture', { name: 'lasso' }, files), /--project/);
    assert.throws(() => run('gesture', { project: 'shop', name: 'pane-pan' }, files), /of the library/);
  });

  it('write what Prettier would leave alone', async () => {
    const cases = [
      ['flow', { mode: 'data-driven' }],
      ['flow', { mode: 'declarative' }],
      ['node', {}],
      ['edge', {}],
      ['gesture', {}],
    ];
    for (const [schematic, options] of cases) {
      const result = run(schematic, { ...options, project: 'shop', name: 'sample', skipInstall: true }, files);
      const source = result.files['src/app/sample/sample.ts'];
      const pretty = await format(source, { parser: 'typescript', singleQuote: true, printWidth: 100 });
      assert.equal(source, pretty, `${schematic} ${options.mode ?? ''}`);
    }
  });
});

it('has migrations for ng update, and none yet', () => {
  assert.deepEqual(require(`${built}migrations.json`), { schematics: {} });
});
