// Checks the tarballs that would be published, not the build output: no code of xyflow or d3, no tests, no path
// of this computer, the licence files, and a manifest whose exports, types and imports all resolve.
//
//   node tools/build/check-tarballs.mjs          packs dist/ first, then checks
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { findUpstream } from './check-upstream.mjs';
import { EXTENSIONS, readExtension } from './extensions.mjs';
import { packAll } from './pack.mjs';
import { root } from './run.mjs';

/** `Map<path, Buffer>` of a .tgz, without the leading `package/`. */
export function readTarball(file) {
  const data = gunzipSync(readFileSync(file));
  const text = (from, length) => data.toString('utf8', from, from + length).replace(/\0[\s\S]*$/, '');
  const files = new Map();
  let long;
  for (let at = 0; at + 512 <= data.length && data[at] !== 0;) {
    const size = parseInt(text(at + 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(data[at + 156] || 48);
    const body = data.subarray(at + 512, at + 512 + size);
    const prefix = text(at + 345, 155);
    const name = long ?? (prefix ? `${prefix}/${text(at, 100)}` : text(at, 100));
    long = undefined;
    if (type === 'x') long = /(?:^|\n)\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))?.[1];
    else if (type === 'L') long = body.toString('utf8').replace(/\0[\s\S]*$/, '');
    else if (type === '0') files.set(name.replace(/^package\//, ''), Buffer.from(body));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The content of every file of the xyflow and d3 packages that are installed, so a copy is recognised. */
export function upstreamHashes(store = join(root, 'node_modules/.pnpm')) {
  const found = new Map();
  if (!existsSync(store)) return found;
  for (const entry of readdirSync(store)) {
    if (!/^(@xyflow\+|d3(-[a-z-]+)?@)/.test(entry)) continue;
    const name = entry.startsWith('@') ? entry.slice(0, entry.indexOf('@', 1)).replace('+', '/') : entry.split('@')[0];
    const directory = join(store, entry, 'node_modules', name);
    if (!existsSync(directory)) continue;
    for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.(m?js|css|ts)$/.test(file.name)) continue;
      const bytes = readFileSync(join(file.parentPath, file.name));
      // A file of a few lines can be the same by chance.
      if (bytes.length > 200) found.set(hash(bytes), `${name}/${file.name}`);
    }
  }
  return found;
}

const TEST_FILE = /(\.(spec|test|test-d|bench)\.[cm]?[jt]s|__(screenshots|snapshots|tests)__|\.oracle\.)/;
const SECRET_FILE = /(^|\/)(\.npmrc|\.env(\..*)?|id_rsa|.*\.pem)$/;
const TEXT = /\.(m?js|cjs|ts|json|map|css|md|template)$|(^|\/)(LICENSE|NOTICE)$/;
const CODE = /\.(m?js|cjs|ts)$/;
/** Drive letters, home directories and file URLs. */
const LOCAL_PATH =
  /(?<![A-Za-z])[A-Za-z]:(\\{1,2}|\/)(Users|CodeBase)\b|file:\/\/\/[A-Za-z/]|(?<![\w.])\/(home|Users)\/[A-Za-z]\w*\//;
/** `import` and `export ... from` at the start of a statement, `import()` and `require()`: not a word in a message. */
const SPECIFIER =
  /(?:(?:^|[;}])\s*(?:import|export)\b(?:[^'"();=]*?\bfrom)?\s*|\b(?:import|require)\(\s*)(['"])([^'"\n]+)\1/gm;

/** Code without comments, whose examples name packages nobody has to install. */
const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');

const packageOf = (specifier) =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');

/** The file a relative import of `from` means, in JavaScript or in a declaration. */
function resolves(files, from, specifier) {
  const target = posix.join(posix.dirname(from), specifier);
  const bare = target.replace(/\.(m?js|cjs)$/, '');
  const candidates = from.endsWith('.d.ts')
    ? [`${bare}.d.ts`, `${target}.d.ts`, `${target}/index.d.ts`, target]
    : [target, `${target}.js`, `${target}.mjs`, `${target}/index.js`, `${target}.json`];
  return candidates.some((candidate) => files.has(candidate));
}

/** Every target of an `exports` value. */
const targetsOf = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(targetsOf));

/**
 * Every problem of one package.
 *
 * @param files what `readTarball` returns
 * @param context `licence` and `notice` as buffers, `local`: the paths of this computer, `hashes` of upstream files
 */
export function checkFiles(files, { licence, notice, local = [], hashes = new Map() }) {
  const problems = [];
  const raw = files.get('package.json');
  if (!raw) return ['has no package.json'];
  const manifest = JSON.parse(raw.toString('utf8'));

  for (const [name, expected] of [
    ['LICENSE', licence],
    ['NOTICE', notice],
  ]) {
    if (!files.has(name)) problems.push(`has no ${name}`);
    else if (!files.get(name).equals(expected)) problems.push(`${name} is not the one of the repository`);
  }
  if (!files.has('README.md')) problems.push('has no README.md');
  if (manifest.license !== 'MIT') problems.push(`license is ${manifest.license}`);

  const needles = local.flatMap((path) => [path, path.replaceAll('\\', '/'), path.replaceAll('\\', '\\\\')]);
  const declared = new Set([
    manifest.name,
    ...Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies }),
  ]);
  for (const [path, bytes] of files) {
    if (TEST_FILE.test(path)) problems.push(`${path}: is a test`);
    if (SECRET_FILE.test(path)) problems.push(`${path}: may hold a secret`);
    const copy = hashes.get(hash(bytes));
    if (copy) problems.push(`${path}: is the file ${copy}`);
    if (!TEXT.test(path)) continue;
    const text = bytes.toString('utf8');
    const needle = needles.find((value) => text.includes(value));
    const match = needle ?? LOCAL_PATH.exec(text)?.[0];
    if (match) problems.push(`${path}: names a path of a computer (${match})`);
    if (path.endsWith('.map')) {
      const tests = (JSON.parse(text).sources ?? []).filter((source) => TEST_FILE.test(source));
      problems.push(...tests.map((source) => `${path}: was built from the test ${source}`));
    }
    // The schematics run in the CLI of the application, which is not a dependency of the library.
    if (!CODE.test(path)) continue;
    for (const [, , specifier] of withoutComments(text).matchAll(SPECIFIER)) {
      if (specifier.startsWith('.')) {
        if (!resolves(files, path, specifier)) problems.push(`${path}: imports ${specifier}, which is not there`);
      } else if (/^(@[\w.-]+\/)?[\w.-]+(\/[\w.-]+)*$/.test(specifier)) {
        const name = packageOf(specifier);
        if (!declared.has(name) && !builtinModules.includes(name)) {
          problems.push(`${path}: imports ${name}, which the manifest does not declare`);
        }
      }
    }
  }

  const present = (target) => {
    const path = posix.normalize(target);
    if (!path.includes('*')) return files.has(path);
    const [start, end] = path.split('*');
    return [...files.keys()].some((file) => file.startsWith(start) && file.endsWith(end));
  };
  for (const [subpath, value] of Object.entries(manifest.exports ?? {})) {
    for (const target of targetsOf(value)) {
      // A package without a stylesheet may still say where one would be.
      if (subpath !== './*.css' && !present(target)) problems.push(`exports ${subpath}: ${target} is not there`);
    }
    if (typeof value === 'object' && value.default?.endsWith('.mjs') && !value.types) {
      problems.push(`exports ${subpath}: has no types`);
    }
  }
  const named = [manifest.main, manifest.module, manifest.types, manifest.typings, manifest.schematics];
  for (const target of [...named, manifest['ng-update']?.migrations]) {
    if (target && !present(target)) problems.push(`package.json: ${target} is not there`);
  }
  for (const section of ['dependencies', 'peerDependencies']) {
    for (const [name, range] of Object.entries(manifest[section] ?? {})) {
      if (/^(workspace|file|link|catalog):/.test(range)) problems.push(`${section}: ${name} is ${range}`);
    }
  }
  return problems;
}

/** `findUpstream` of the build output, over what is in a tarball. */
function upstreamIn(files, pkg) {
  const directory = mkdtempSync(join(tmpdir(), 'wireloom-tarball-'));
  try {
    for (const [path, bytes] of files) {
      mkdirSync(dirname(join(directory, path)), { recursive: true });
      writeFileSync(join(directory, path), bytes);
    }
    const optional = EXTENSIONS.includes(pkg) ? readExtension(root, pkg).optional : undefined;
    return findUpstream(directory, optional).map((finding) => finding.slice(directory.length + 1));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** Every problem of the packed packages, as lines. */
export function checkTarballs(packed) {
  const context = {
    licence: readFileSync(join(root, 'LICENSE')),
    notice: readFileSync(join(root, 'NOTICE')),
    local: [root.replace(/[\\/]$/, ''), homedir()],
    hashes: upstreamHashes(),
  };
  const problems = packed.flatMap(({ pkg, name, file }) => {
    const files = readTarball(file);
    return [...checkFiles(files, context), ...upstreamIn(files, pkg)].map((problem) => `${name}: ${problem}`);
  });
  const versions = new Set(packed.filter((entry) => !entry.private).map((entry) => entry.version));
  if (versions.size > 1) problems.push(`the published packages have different versions: ${[...versions].join(', ')}`);
  return problems;
}

if (import.meta.filename === process.argv[1]) {
  const packed = packAll();
  const problems = checkTarballs(packed);
  if (problems.length > 0) {
    console.error(problems.map((problem) => `tarballs: ${problem}`).join('\n'));
    process.exit(1);
  }
  console.log(`tarballs: ${packed.length} packages are fit to be published.`);
}
