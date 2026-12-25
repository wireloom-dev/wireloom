// What makes the build of the site fail. Needs the built libraries (`pnpm build:libs`) for the reference.
//   node --test apps/docs/tools/content.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readGuides, searchIndex } from './content.mjs';
import { exampleList } from './examples.mjs';
import { parseMarkdown } from './markdown.mjs';
import { buildReference, readGolden } from './reference.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const made = [];
after(() => made.forEach((directory) => rmSync(directory, { recursive: true, force: true })));

const EMPTY = {
  'apps/docs/src/samples/.keep': '',
  'apps/docs/src/gallery.json': '[]',
  'apps/examples/src/app/examples/.keep': '',
};

/** A workspace with the given files. */
function workspace(files) {
  const directory = mkdtempSync(join(tmpdir(), 'docs-'));
  made.push(directory);
  for (const [name, text] of Object.entries({ ...EMPTY, ...files })) {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), text);
  }
  return directory;
}

const guides = (guide, more = {}) =>
  workspace({ 'docs/guides/nav.json': '[{"title":"T","pages":["a"]}]', 'docs/guides/a.md': guide, ...more });

test('markup in a guide stays text', () => {
  const [paragraph] = parseMarkdown('Say <script>alert(1)</script> and `<b>`.', 'a.md');
  assert.deepEqual(paragraph.text, ['Say <script>alert(1)</script> and ', { code: '<b>' }, '.']);
});

test('what the subset does not have is an error', () => {
  for (const source of [
    '<div>html</div>',
    '![image](https://example.com/a.png)',
    '```ts\nconst a = 1;\n```',
    '```sh\nnot closed',
    '[run](javascript:void)',
    '- a\n  - nested',
    '| a |\n| b |',
    '> quoted',
  ]) {
    assert.throws(() => parseMarkdown(source, 'a.md'), /a\.md:\d+: /, source);
  }
});

test('a sample is read from its file, and a missing or unused one is an error', () => {
  const shown = guides('# A\n\n::sample one.ts', { 'apps/docs/src/samples/one.ts': 'export const one = 1;\n' });
  assert.equal(readGuides(shown, []).guides.a.blocks[1].text, 'export const one = 1;');
  assert.throws(() => readGuides(guides('# A\n\n::sample two.ts'), []), /there is no sample/);
  const unused = guides('# A', { 'apps/docs/src/samples/one.ts': '' });
  assert.throws(() => readGuides(unused, []), /No guide shows/);
});

test('a link to no page, an unknown example and a guide outside the navigation are errors', () => {
  assert.throws(() => readGuides(guides('# A\n\n[b](/guides/b)'), []), /leads nowhere/);
  assert.throws(() => readGuides(guides('# A\n\n[a](/guides/a#none)'), []), /leads nowhere/);
  assert.throws(() => readGuides(guides('# A\n\n[x](/reference/x)'), []), /leads nowhere/);
  assert.doesNotThrow(() => readGuides(guides('# A\n\n## Part\n\n[a](/guides/a#part)'), []));
  assert.throws(() => readGuides(guides('# A\n\n::example none'), []), /no example "none"/);
  assert.throws(() => readGuides(guides('# A', { 'docs/guides/b.md': '# B' }), []), /does not list "b"/);
});

test('the live examples are the ones the guides name', () => {
  const page = 'apps/examples/src/app/examples/history/undo/undo.ts';
  const list = exampleList(guides('# A\n\n::example undo', { [page]: '', 'docs/guides/plugins/b.md': '# B\n\n::example undo' }));
  assert.equal(list.split("'undo': () => import('../../../examples/src/app/examples/history/undo/undo'),").length, 2);
  assert.throws(() => exampleList(guides('# A\n\n::example none')), /docs\/guides\/a\.md: .*no example "none"/);
});

test('the gallery adds its examples, and an unknown one is an error', () => {
  const page = 'apps/examples/src/app/examples/history/undo/undo.ts';
  const gallery = (name) => JSON.stringify([{ name, group: 'G', title: 'Undo', line: 'L', guide: 'a' }]);
  const list = exampleList(guides('# A', { [page]: '', 'apps/docs/src/gallery.json': gallery('undo') }));
  assert.match(list, /'undo': \(\) => import/);
  assert.match(list, /GALLERY.*=\s*\[\{"name":"undo"/);
  assert.throws(() => exampleList(guides('# A', { 'apps/docs/src/gallery.json': gallery('none') })), /no example "none"/);
});

test('the search knows pages, headings and exports, each export once', () => {
  const { nav, guides: pages } = readGuides(guides('# A\n\n## Part'), []);
  const entries = [{ id: 'core', specifier: '@w/core', symbols: [{ name: 'one', from: '' }, { name: 'two', from: 'kernel' }] }];
  assert.deepEqual(searchIndex({ nav, guides: pages, entries }), [
    { title: 'A', in: 'T', href: 'guides/a' },
    { title: 'Part', in: 'A', href: 'guides/a#part' },
    { title: 'one', in: '@w/core', href: 'reference/core#one' },
  ]);
});

test('a section with a directory takes in the pages nobody listed', () => {
  const files = {
    'docs/guides/nav.json': '[{"title":"T","pages":["a"]},{"title":"P","directory":"plugins","pages":["plugins-b"]}]',
    'docs/guides/plugins/b.md': '# B',
    'docs/guides/plugins/c.md': '# C\n\n[b](/guides/plugins-b)',
  };
  const { nav } = readGuides(guides('# A', files), []);
  assert.deepEqual(nav[1].pages, [
    { slug: 'plugins-b', title: 'B' },
    { slug: 'plugins-c', title: 'C' },
  ]);
  assert.throws(() => readGuides(guides('# A', { 'docs/guides/other/d.md': '# D' }), []), /does not list "other-d"/);
});

test('a golden gives the signature of each export, without what belongs to the compiler', () => {
  const ts = createRequire(join(root, 'package.json'))('typescript');
  const golden = '```ts\nimport { B } from "b";\nexport class A {\n    a: B;\n    static ɵfac: unknown;\n}\n```';
  assert.deepEqual([...readGolden(ts, golden)], [['A', 'export class A {\n    a: B;\n}']]);
});

test('every export of every entry point is in the reference, with its words', async () => {
  const { entries, problems } = await buildReference(root);
  assert.deepEqual(problems, []);
  // Every golden that exports something has a page. Only an extension that is not written yet exports nothing.
  const written = readdirSync(join(root, 'api')).filter((file) =>
    /^export /m.test(readFileSync(join(root, 'api', file), 'utf8')),
  );
  assert.deepEqual(entries.map(({ id }) => `${id}.api.md`).sort(), written.sort());
  const libraries = entries.filter(({ id }) => /^(kernel|primitives|core)(-|$)/.test(id));
  assert.equal(libraries.length, 14);
  for (const entry of libraries) assert.ok(entry.symbols.length > 0, entry.specifier);
  for (const entry of entries) {
    for (const symbol of entry.symbols) assert.ok(symbol.from || (symbol.doc && symbol.signature), symbol.name);
  }
});

test('an export without TSDoc is a problem', async () => {
  const fake = workspace({
    'api/kernel.api.md': '```ts\nexport const bare: 1;\n```',
    'dist/kernel/public-api.d.ts': 'export declare const bare = 1;\n',
  });
  const types = join(fake, 'dist/kernel/public-api.d.ts');
  mkdirSync(join(fake, 'tools/build'), { recursive: true });
  writeFileSync(
    join(fake, 'tools/build/packages.mjs'),
    `export const entryPoints = () => [{ pkg: 'kernel', id: 'kernel', types: ${JSON.stringify(types)} }];`,
  );
  const { problems } = await buildReference(fake, root);
  assert.deepEqual(problems, ['@wireloom/kernel: bare has no TSDoc.']);
});

test('the site is committed to gh-pages: only its files, after the last commit, and only when it changed', () => {
  const directory = mkdtempSync(join(tmpdir(), 'docs-'));
  made.push(directory);
  const git = (at, ...args) => execFileSync('git', ['-C', join(directory, at), ...args], { encoding: 'utf8' }).trim();
  const write = (name, text) => {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), text);
  };
  const publish = () =>
    spawnSync(process.execPath, [join(root, 'apps/docs/tools/publish.mjs')], {
      cwd: join(directory, 'source'),
      encoding: 'utf8',
    });
  mkdirSync(join(directory, 'remote'));
  git('remote', 'init', '--quiet', '--bare');
  write('source/.gitignore', 'dist\n*.json\n');
  git('source', 'init', '--quiet');
  git('source', 'config', 'user.name', 'Test');
  git('source', 'config', 'user.email', 'test@example.com');
  git('source', 'config', 'commit.gpgsign', 'false');
  git('source', 'remote', 'add', 'origin', join(directory, 'remote'));
  git('source', 'add', '.gitignore');
  git('source', 'commit', '--quiet', '-m', 'the source');

  assert.equal(publish().status, 1, 'nothing is built yet');

  write('source/dist/pages/browser/index.html', 'one\n');
  write('source/dist/pages/browser/.nojekyll', '');
  write('source/dist/pages/browser/search.json', '[]');
  write('source/dist/pages/browser/old/index.html', 'old');
  const first = publish();
  assert.equal(first.status, 0, first.stderr);
  const files = () => git('remote', 'ls-tree', '-r', '--name-only', 'gh-pages').split('\n');
  assert.deepEqual(files(), ['.nojekyll', 'index.html', 'old/index.html', 'search.json']);

  assert.match(publish().stdout, /already has this site/);
  assert.equal(git('remote', 'rev-list', '--count', 'gh-pages'), '1');

  write('source/dist/pages/browser/index.html', 'two\n');
  rmSync(join(directory, 'source/dist/pages/browser/old'), { recursive: true });
  assert.equal(publish().status, 0);
  assert.deepEqual(files(), ['.nojekyll', 'index.html', 'search.json']);
  assert.equal(git('remote', 'show', 'gh-pages:index.html'), 'two');
  assert.equal(git('remote', 'rev-list', '--count', 'gh-pages'), '2');
  assert.equal(git('source', 'status', '--porcelain'), '');
  assert.equal(git('source', 'branch', '--list', 'gh-pages'), '');
});
