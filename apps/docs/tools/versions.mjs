// The site of every released version in one directory: the newest at the base, each older one below it, at /v1.0/.
//   node apps/docs/tools/versions.mjs [/name-of-the-repository/]
// Run it after pages.mjs with the same address. An older site is built from the tag of its release, so it shows the
// guides, the reference and the running examples of that version. What was built is kept in dist/site-versions.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** `1.0` of `1.0.3`: a patch has the documentation of its minor version. */
export const minorOf = (version) => version.split('.').slice(0, 2).join('.');

/**
 * The versions before the current one, newest first, each with the tag of its last patch. Release candidates have no
 * site.
 *
 * @param tags the tags of the repository
 * @param current the version of the packages, such as `1.1.0`
 */
export function olderVersions(tags, current) {
  const number = (version) => version.split('.').map(Number);
  const compare = (a, b) => number(a).reduce((order, part, index) => order || part - number(b)[index], 0);
  const latest = new Map();
  for (const tag of tags) {
    const [, version] = /^v(\d+\.\d+\.\d+)$/.exec(tag) ?? [];
    if (!version || minorOf(version) === minorOf(current) || compare(version, current) > 0) continue;
    const other = latest.get(minorOf(version));
    if (!other || compare(version, other) > 0) latest.set(minorOf(version), version);
  }
  return [...latest.values()].sort((a, b) => compare(b, a)).map((version) => ({ version: minorOf(version), tag: `v${version}` }));
}

const STYLE = `<style>
.old-version{margin:0;padding:10px 16px;text-align:center;font:600 1rem/1.4 'Site Text',sans-serif;color:#120919;background:#ffc45e}
.old-version a{color:inherit;text-decoration:underline}
</style>`;

/**
 * A page of an older version with a line on top that says so. The line is outside of the application, so that it can be
 * on a site that was built before it was thought of, and hydration does not see it.
 *
 * @param html the page
 * @param version the version it is about
 * @param newest `{ version, href, same }`: `same` when the newest site has this page, which is then the one to index
 */
export function markOld(html, version, newest) {
  const canonical = newest.same ? `<link rel="canonical" href="${newest.href}">` : '';
  const line = `<p class="old-version">This is the documentation of Wireloom ${version}. <a href="${newest.href}">Go to ${newest.version}</a></p>`;
  return html.replace('</head>', () => `${canonical}${STYLE}</head>`).replace(/<body[^>]*>/, (body) => body + line);
}

function build({ version, tag }, base, kept) {
  if (existsSync(kept)) return;
  const source = join('.worktrees', `site-${tag}`);
  const run = (command) => {
    const { status } = spawnSync(command, { cwd: source, shell: true, stdio: 'inherit' });
    if (status !== 0) throw new Error(`versions: "${command}" failed in ${tag}.`);
  };
  execFileSync('git', ['worktree', 'add', '--detach', source, tag], { stdio: 'inherit' });
  try {
    run('pnpm install --frozen-lockfile');
    run('pnpm build:libs');
    run(`pnpm site:build ${base}v${version}`);
    // Whole or not at all: a run that stopped in between must not leave half a site for the next one.
    rmSync(`${kept}.part`, { recursive: true, force: true });
    cpSync(join(source, 'dist/pages/browser'), `${kept}.part`, { recursive: true });
    renameSync(`${kept}.part`, kept);
  } finally {
    // Not `git worktree remove`: on Windows it fails on the long paths below node_modules.
    rmSync(source, { recursive: true, force: true });
    execFileSync('git', ['worktree', 'prune'], { stdio: 'inherit' });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const name = (process.argv[2] ?? '').replace(/^\/+|\/+$/g, '');
  const base = name ? `/${name}/` : '/';
  const out = 'dist/pages/browser';
  if (!existsSync(join(out, 'index.html'))) throw new Error('versions: run "pnpm site:build" first.');
  const { version: current } = JSON.parse(readFileSync('packages/core/package.json', 'utf8'));
  const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split('\n');
  // Without the tags the older sites would silently disappear.
  if (!tags.some((tag) => tag.startsWith('v'))) throw new Error('versions: this checkout has no tags. Fetch them first.');

  const older = olderVersions(tags, current);
  const store = join('dist/site-versions', name || 'root');
  mkdirSync(store, { recursive: true });
  for (const entry of older) {
    const kept = join(store, entry.tag);
    build(entry, base, kept);
    const site = join(out, `v${entry.version}`);
    rmSync(site, { recursive: true, force: true });
    cpSync(kept, site, { recursive: true });
    for (const file of readdirSync(site, { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('.html'))) {
      const path = file.replaceAll('\\', '/').replace(/index\.html$/, '');
      const same = existsSync(join(out, path, 'index.html'));
      const newest = { version: minorOf(current), href: base + (same ? path : ''), same };
      writeFileSync(join(site, file), markOld(readFileSync(join(site, file), 'utf8'), entry.version, newest));
    }
  }
  const versions = [
    { version: minorOf(current), path: '' },
    ...older.map(({ version }) => ({ version, path: `v${version}/` })),
  ];
  writeFileSync(join(out, 'versions.json'), JSON.stringify(versions));
  console.log(`versions: ${versions.map(({ version }) => version).join(', ')} below ${base}.`);
}
