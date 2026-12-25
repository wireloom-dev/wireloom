// Packs what `pnpm build:libs` has built into the tarballs a release publishes, in dist/release/tarballs.
// Nothing is sent anywhere: `npm pack` reads the directory and writes a file.
//
//   node tools/build/pack.mjs
//
// `WIRELOOM_REPOSITORY_URL` (https://github.com/owner/name) becomes `repository` of every manifest, which
// npm compares with the provenance of a publication.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PACKAGES } from './packages.mjs';
import { root } from './run.mjs';

export const RELEASE = join(root, 'dist/release');

/** The environment of an npm that reads nothing of this user, so no token and no private registry. */
export function npmEnvironment(directory, extra = {}) {
  mkdirSync(directory, { recursive: true });
  const empty = join(directory, 'empty.npmrc');
  writeFileSync(empty, '');
  const own = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(npm|pnpm)_/i.test(name)));
  return {
    ...own,
    npm_config_userconfig: empty,
    npm_config_globalconfig: join(directory, 'global.npmrc'),
    npm_config_audit: 'false',
    npm_config_fund: 'false',
    npm_config_update_notifier: 'false',
    ...extra,
  };
}

/** The npm that came with the running Node. */
export function npmCli() {
  const beside = dirname(process.execPath);
  const found = [join(beside, 'node_modules/npm'), join(beside, '../lib/node_modules/npm')]
    .map((directory) => join(directory, 'bin/npm-cli.js'))
    .find(existsSync);
  if (!found) throw new Error(`no npm beside ${process.execPath}`);
  return found;
}

function readme({ name, description }) {
  return `# ${name}

${description}

Part of Wireloom, a library for node-based editors in Angular. All packages of Wireloom carry the same version.

Wireloom is an independent project, not affiliated with or endorsed by xyflow (webkid GmbH) or by the Angular
team. It ports behaviour, data shapes, algorithms and styles from xyflow. MIT licensed: see LICENSE and NOTICE.
`;
}

/** `https://github.com/owner/name` as the `repository` of a manifest. */
export function repositoryOf(url, directory) {
  return { type: 'git', url: `git+${url.replace(/\.git$|\/$/, '')}.git`, directory };
}

/** `[{ pkg, name, version, private, file }]` of every built package. */
export function packAll({ repository = process.env.WIRELOOM_REPOSITORY_URL } = {}) {
  const stage = join(RELEASE, 'stage');
  const tarballs = join(RELEASE, 'tarballs');
  rmSync(stage, { recursive: true, force: true });
  rmSync(tarballs, { recursive: true, force: true });
  mkdirSync(tarballs, { recursive: true });
  const env = npmEnvironment(join(RELEASE, 'npm'), { npm_config_cache: join(RELEASE, 'npm/cache') });
  return PACKAGES.map((pkg) => {
    const dist = join(root, 'dist', pkg);
    if (!existsSync(join(dist, 'package.json'))) throw new Error(`${dist} is missing; run pnpm build:libs first`);
    const directory = join(stage, pkg);
    cpSync(dist, directory, { recursive: true });
    for (const file of ['LICENSE', 'NOTICE']) cpSync(join(root, file), join(directory, file));
    const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    if (repository) manifest.repository = repositoryOf(repository, `packages/${pkg}`);
    writeFileSync(join(directory, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    if (!existsSync(join(directory, 'README.md'))) writeFileSync(join(directory, 'README.md'), readme(manifest));
    const packed = spawnSync(process.execPath, [npmCli(), 'pack', '--pack-destination', tarballs, '--json'], {
      cwd: directory,
      env,
      encoding: 'utf8',
    });
    if (packed.status !== 0) throw new Error(`npm pack ${pkg}: ${packed.stderr}`);
    const { name, version } = manifest;
    const file = join(tarballs, `${name.replace('@', '').replace('/', '-')}-${version}.tgz`);
    if (!existsSync(file)) throw new Error(`npm pack ${pkg} did not write ${file}`);
    return { pkg, name, version, private: manifest.private === true, file };
  });
}

if (import.meta.filename === process.argv[1]) {
  for (const { name, version, file } of packAll()) console.log(`${name}@${version}  ${file}`);
}
