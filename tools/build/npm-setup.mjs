// What the owner runs once, signed in to npm: registers the packages, and lets the release workflow of GitHub
// publish them. After it no token is needed, here or on GitHub (RELEASING.md).
//
//   node tools/build/npm-setup.mjs            says what it would do, and changes nothing
//   node tools/build/npm-setup.mjs --apply    does it; npm asks for the second factor in the browser
//
// npm can trust a workflow only for a package that exists. So a package that is not there yet gets an empty first
// version, `0.0.0`. Can be run again: what is registered already is left alone.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { npmCli, repositoryOf } from './pack.mjs';
import { readPackages } from './release.mjs';

export const REPOSITORY = 'wireloom-dev/wireloom';
export const WORKFLOW = 'release.yml';
export const ENVIRONMENT = 'npm-release';
const FIRST = '0.0.0';
const REGISTRY = 'https://registry.npmjs.org';

/** The manifest of the empty first version. */
export function firstManifest({ pkg, name }) {
  return {
    name,
    version: FIRST,
    description: 'Reserved for Wireloom. The first release follows.',
    license: 'MIT',
    repository: repositoryOf(`https://github.com/${REPOSITORY}`, `packages/${pkg}`),
  };
}

/** The arguments with which npm trusts the workflow, and only it, with a package. */
export const trustArguments = (name) => [
  ...['trust', 'github', name, '--file', WORKFLOW, '--repo', REPOSITORY, '--env', ENVIRONMENT],
  ...['--allow-publish', '--yes'],
];

/** Whether an npm knows `npm trust`, which came with 11.15. */
export function knowsTrust(version) {
  const [major = 0, minor = 0] = version.split('.').map(Number);
  return major > 11 || (major === 11 && minor >= 15);
}

const npm = (args, options = {}) => spawnSync(process.execPath, [npmCli(), ...args], { stdio: 'inherit', ...options });
const ask = (args) => npm(args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

async function exists(name) {
  const { status } = await fetch(`${REGISTRY}/${name.replace('/', '%2f')}`);
  if (status !== 200 && status !== 404) throw new Error(`${REGISTRY} answers ${String(status)} for ${name}`);
  return status === 200;
}

function publishFirst(entry) {
  const directory = mkdtempSync(join(tmpdir(), 'wireloom-npm-'));
  try {
    writeFileSync(join(directory, 'package.json'), `${JSON.stringify(firstManifest(entry), null, 2)}\n`);
    writeFileSync(join(directory, 'README.md'), `# ${entry.name}\n\nReserved. The first release follows.\n`);
    return npm(['publish', '--access', 'public', '--registry', REGISTRY], { cwd: directory }).status === 0;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (import.meta.filename === process.argv[1]) {
  const apply = process.argv.includes('--apply');
  const version = ask(['--version']).stdout.trim();
  if (!knowsTrust(version)) {
    console.error(`npm-setup: npm ${version} cannot do this; it takes 11.15 or newer.`);
    process.exit(1);
  }
  const user = ask(['whoami', '--registry', REGISTRY]);
  if (apply && user.status !== 0) {
    console.error('npm-setup: nobody is signed in. Run `npm login` first.');
    process.exit(1);
  }
  const packages = readPackages().filter((entry) => !entry.private);
  const failed = [];
  for (const entry of packages) {
    const there = await exists(entry.name);
    if (!apply) {
      console.log(`${entry.name}: ${there ? 'is on npm' : `publish the empty ${FIRST}`}, then trust ${WORKFLOW}`);
      continue;
    }
    console.log(`\n== ${entry.name}`);
    const ready = there || publishFirst(entry);
    if (!ready || npm([...trustArguments(entry.name), '--registry', REGISTRY]).status !== 0) failed.push(entry.name);
  }
  if (!apply) console.log(`\n${String(packages.length)} packages. Nothing was changed; --apply does it.`);
  else if (failed.length > 0) {
    console.error(`\nnpm-setup: not finished for ${failed.join(', ')}. What npm said is above; run it again.`);
    process.exit(1);
  } else console.log('\nDone. npm forgets this set-up unless the first release goes out within two days.');
}
