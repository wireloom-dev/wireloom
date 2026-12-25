// The release tooling: `node --test tools/build/release.test.mjs`. Needs no build and no network.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, it } from 'node:test';
import { checkFiles, readTarball } from './check-tarballs.mjs';
import { npmCli, npmEnvironment, repositoryOf } from './pack.mjs';
import {
  changelogSection,
  distTag,
  needsApproval,
  pendingChangesets,
  readPackages,
  releaseNotes,
  releasePlan,
  releaseProblems,
} from './release.mjs';
import { firstManifest, knowsTrust, trustArguments } from './npm-setup.mjs';
import { root } from './run.mjs';

const temporary = mkdtempSync(join(tmpdir(), 'wireloom-release-test-'));
after(() => rmSync(temporary, { recursive: true, force: true }));

const licence = Buffer.from('MIT');
const notice = Buffer.from('notice');

/** A package that passes, with some files or manifest fields of its own. */
function packageOf(files = {}, manifest = {}) {
  const all = {
    'package.json': JSON.stringify({
      name: '@wireloom/x',
      license: 'MIT',
      exports: { '.': { types: './index.d.ts', default: './index.mjs' } },
      ...manifest,
    }),
    LICENSE: licence,
    NOTICE: notice,
    'README.md': '# x',
    'index.mjs': 'export const a = 1;\n',
    'index.d.ts': 'export declare const a: number;\n',
    ...files,
  };
  return new Map(Object.entries(all).map(([name, value]) => [name, Buffer.from(value)]));
}
const check = (files, manifest, context = {}) =>
  checkFiles(packageOf(files, manifest), { licence, notice, ...context });

it('passes a package that is in order, also with a package name in a message', () => {
  assert.deepEqual(check(), []);
  const message = `export const help = "Please import '@wireloom/core/styles/style.css'";\n// import x from 'd3';\n`;
  assert.deepEqual(check({ 'index.mjs': message }), []);
});

it('finds tests, secrets, local paths and missing licence files', () => {
  assert.match(check({ 'a.spec.js': '' }).join(), /a\.spec\.js: is a test/);
  assert.match(check({ '.npmrc': '' }).join(), /may hold a secret/);
  assert.match(check({ 'a.js': '// C:\\CodeBase\\x' }).join(), /names a path/);
  assert.match(check({ 'a.js': '// /home/runner/work/x' }).join(), /names a path/);
  assert.match(check({ 'a.js': 'x' }, {}, { local: ['x'] }).join(), /names a path/);
  assert.match(check({ 'a.js.map': '{"sources":["../src/a.spec.ts"]}' }).join(), /built from the test/);
  const without = packageOf();
  without.delete('NOTICE');
  assert.deepEqual(checkFiles(without, { licence, notice }), ['has no NOTICE']);
});

it('finds imports and entry points that do not resolve, and undeclared dependencies', () => {
  assert.match(check({ 'index.mjs': "import './missing.js';\n" }).join(), /which is not there/);
  assert.match(check({ 'index.mjs': "export * from 'left-pad';\n" }).join(), /does not declare/);
  assert.deepEqual(check({ 'index.mjs': "import a from 'left-pad';\n" }, { dependencies: { 'left-pad': '1' } }), []);
  assert.match(check({}, { exports: { '.': './gone.mjs' } }).join(), /gone\.mjs is not there/);
  assert.match(check({}, { types: './gone.d.ts' }).join(), /gone\.d\.ts is not there/);
  assert.match(check({}, { peerDependencies: { a: 'workspace:*' } }).join(), /workspace/);
});

it('recognises a copied file of xyflow or d3 by its content', () => {
  const copy = 'export const d3 = 1;';
  const hashes = new Map([[createHash('sha256').update(copy).digest('hex'), 'd3-zoom/zoom.js']]);
  assert.match(check({ 'a.js': copy }, {}, { hashes }).join(), /is the file d3-zoom\/zoom\.js/);
});

it('reads what npm pack writes, long names included', () => {
  const directory = join(temporary, 'pkg');
  const long = `${'deep/'.repeat(30)}file.js`;
  mkdirSync(join(directory, 'deep/'.repeat(30)), { recursive: true });
  writeFileSync(join(directory, long), 'export {};\n');
  writeFileSync(join(directory, 'package.json'), '{"name":"x","version":"1.0.0"}');
  const env = npmEnvironment(join(temporary, 'npm'), { npm_config_cache: join(temporary, 'cache') });
  const packed = spawnSync(process.execPath, [npmCli(), 'pack'], { cwd: directory, env });
  assert.equal(packed.status, 0, String(packed.stderr));
  const files = readTarball(join(directory, 'x-1.0.0.tgz'));
  assert.equal(String(files.get(long)), 'export {};\n');
});

const layers = (version) =>
  ['kernel', 'primitives', 'core'].map((pkg) => ({ pkg, name: `@wireloom/${pkg}`, version, private: false }));
const plugins = { pkg: 'plugins', name: '@wireloom/plugins', version: '0.0.0', private: true };

it('refuses a release that is not versioned, not in step or not confirmed', () => {
  const ready = { confirm: 'publish 1.0.0', packages: [...layers('1.0.0'), plugins], changesets: [] };
  assert.deepEqual(releaseProblems(ready), []);
  assert.match(releaseProblems({ ...ready, confirm: 'publish' }).join(), /exactly "publish 1\.0\.0"/);
  assert.match(releaseProblems({ ...ready, changesets: ['a'] }).join(), /not versioned/);
  assert.match(releaseProblems({ ...ready, packages: layers('0.0.0') }).join(), /nothing has been versioned/);
  const apart = [...layers('1.0.0').slice(1), ...layers('1.0.1').slice(0, 1)];
  assert.match(releaseProblems({ ...ready, packages: apart }).join(), /differ/);
  const extension = [...layers('1.0.0'), { ...plugins, private: false }];
  assert.match(releaseProblems({ ...ready, packages: extension }).join(), /plugins is 0\.0\.0/);
});

it('keeps a release candidate away from "latest" and leaves private packages out', () => {
  assert.equal(distTag('1.0.0-rc.0'), 'next');
  assert.equal(distTag('1.0.0'), 'latest');
  const packed = [...layers('1.0.0'), plugins].map((entry) => ({ ...entry, file: `/t/${entry.pkg}.tgz` }));
  assert.deepEqual(releasePlan(packed).tarballs, ['kernel.tgz', 'primitives.tgz', 'core.tgz']);
});

it('counts the changesets that wait, not the ones a release candidate has moved aside', () => {
  const folder = join(temporary, 'ws/.changeset');
  mkdirSync(join(folder, 'pre'), { recursive: true });
  for (const name of ['README', 'one', 'pre/used']) writeFileSync(join(folder, `${name}.md`), '');
  assert.deepEqual(pendingChangesets(join(temporary, 'ws')), ['one']);
});

it('writes the release notes from the changelogs', () => {
  const changelog = '# x\n\n## 1.0.0\n\n### Major Changes\n\n- First.\n\n## 0.1.0\n\n- Old.\n';
  assert.equal(changelogSection(changelog, '1.0.0'), '### Major Changes\n\n- First.');
  assert.equal(changelogSection(changelog, '2.0.0'), '');
  const notes = releaseNotes(layers('1.0.0'), '1.0.0', ({ pkg }) => (pkg === 'core' ? changelog : ''));
  assert.match(notes, /## @wireloom\/core\n\n### Major Changes/);
  assert.match(notes, /## @wireloom\/kernel\n\nNo changes of its own/);
});

it('takes an environment without a reviewer for one that approves nothing', () => {
  assert.equal(needsApproval({ message: 'Not Found' }), false);
  assert.equal(needsApproval({ protection_rules: [{ type: 'wait_timer' }] }), false);
  assert.equal(needsApproval({ protection_rules: [{ type: 'required_reviewers', reviewers: [] }] }), false);
  assert.equal(needsApproval({ protection_rules: [{ type: 'required_reviewers', reviewers: [{}] }] }), true);
});

it('names the repository as npm compares it with the provenance', () => {
  assert.deepEqual(repositoryOf('https://github.com/o/n.git', 'packages/core'), {
    type: 'git',
    url: 'git+https://github.com/o/n.git',
    directory: 'packages/core',
  });
});

it('has a release workflow only a person can start, that publishes behind the environment', () => {
  const workflow = readFileSync(join(root, '.github/workflows/release.yml'), 'utf8');
  const triggers = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\njobs:'));
  assert.match(triggers, /workflow_dispatch:/);
  assert.doesNotMatch(triggers, /\b(push|pull_request|schedule|workflow_run|workflow_call|release):/);
  const [rehearse, publish] = workflow.split(/\n {2}publish:\n/);
  assert.doesNotMatch(rehearse, /npm publish|id-token/);
  // npm knows the workflow itself, so there is no secret somebody could take.
  assert.doesNotMatch(workflow, /NPM_TOKEN|NODE_AUTH_TOKEN|secrets\./);
  assert.match(publish, /id-token: write/);
  assert.match(publish, /environment: npm-release/);
  assert.match(publish, /if: \$\{\{ !inputs\.dry_run/);
  // Without the "./" npm looks for a repository of that name on GitHub.
  assert.match(publish, /npm publish "\.\/tarballs\/\$file" .*--provenance/);
});

it('sets npm up for the workflow that publishes, and for nothing else', () => {
  const args = trustArguments('@wireloom/core').join(' ');
  assert.match(
    args,
    /^trust github @wireloom\/core --file release\.yml --repo wireloom-dev\/wireloom --env npm-release /,
  );
  assert.match(readFileSync(join(root, '.github/workflows/release.yml'), 'utf8'), /environment: npm-release/);
  const first = firstManifest({ pkg: 'core', name: '@wireloom/core' });
  assert.equal(first.version, '0.0.0');
  assert.equal(first.repository.url, 'git+https://github.com/wireloom-dev/wireloom.git');
  assert.deepEqual(['11.14.2', '11.15.0', '12.0.0', '10.99.0'].map(knowsTrust), [false, true, true, false]);
});

it('publishes every package but the schematics, which are inside of the core', () => {
  assert.deepEqual(
    readPackages().filter((entry) => entry.private),
    [],
  );
});
