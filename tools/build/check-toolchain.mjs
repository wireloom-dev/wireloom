// Refuses a toolchain Angular 22 does not support, before anything else runs.
// Also the `preinstall` script, so it imports nothing but Node.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

/** `^22.22.3 || ^24.15.0 || >=26.0.0` */
export function nodeSupported(version) {
  const [major, minor, patch] = version.replace(/^v/, '').split('.').map(Number);
  if (major === 22) return minor > 22 || (minor === 22 && patch >= 3);
  if (major === 24) return minor >= 15;
  return major >= 26;
}

export const pnpmSupported = (version) => version.startsWith('12.');
export const typescriptSupported = (version) => /^~?6\.0\.\d+$/.test(version);

function pnpmVersion() {
  const fromAgent = /pnpm\/(\S+)/.exec(process.env.npm_config_user_agent ?? '')?.[1];
  return fromAgent ?? execSync('pnpm --version', { cwd: root, encoding: 'utf8' }).trim();
}

function check() {
  const problems = [];
  if (!nodeSupported(process.version)) {
    problems.push(`Node ${process.version} is not supported; use ${read('.node-version').trim()} (.node-version).`);
  }
  const pnpm = pnpmVersion();
  if (!pnpmSupported(pnpm)) problems.push(`pnpm 12 is required, found ${pnpm}.`);
  const declared = JSON.parse(read('package.json')).devDependencies.typescript;
  if (!typescriptSupported(declared))
    problems.push(`TypeScript must be pinned to 6.0.x, package.json has ${declared}.`);
  const installed = 'node_modules/typescript/package.json';
  if (existsSync(join(root, installed)) && !typescriptSupported(JSON.parse(read(installed)).version)) {
    problems.push(`TypeScript 6.0.x is required, ${JSON.parse(read(installed)).version} is installed.`);
  }
  if (existsSync(join(root, 'pnpm-lock.yaml')) && /^ {2}'?zone\.js@/m.test(read('pnpm-lock.yaml'))) {
    problems.push('zone.js is in the lockfile; this workspace is zoneless.');
  }
  if (problems.length > 0) {
    console.error(problems.map((problem) => `toolchain: ${problem}`).join('\n'));
    process.exit(1);
  }
  console.log(`toolchain: Node ${process.version}, pnpm ${pnpm}, TypeScript ${declared}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) check();
