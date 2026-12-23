#!/usr/bin/env node
// Fails when `upstream/` is not what the sync wrote for the pin in plan/manifest/project.mjs. Works
// offline: UPSTREAM.json records the git blob id upstream has for every copied file.
//
//   node tools/upstream/check.mjs
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { project } from '../../plan/manifest.mjs';
import { createShims, isShim, readShimTable } from './shims.mjs';
import { filesBelow, SPECS, UPSTREAM } from './sync.mjs';

const blobId = (bytes) => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** Every difference between the vendored directory and the pin, as readable lines. */
export function checkVendored({ directory = UPSTREAM, pin = project.upstream, table = readShimTable() } = {}) {
  const read = (path) => readFileSync(join(directory, path));
  const missing = ['UPSTREAM.json', 'api.json'].filter((path) => !existsSync(join(directory, path)));
  if (missing.length > 0) return missing.map((path) => `${path} is missing`);

  const problems = [];
  const { files, ...record } = JSON.parse(read('UPSTREAM.json').toString());
  for (const key of ['repo', 'commit', 'versions']) {
    if (!isDeepStrictEqual(record[key], pin[key])) problems.push(`UPSTREAM.json: ${key} differs from project.mjs`);
  }
  if (JSON.parse(read('api.json').toString()).commit !== pin.commit) problems.push('api.json is not from the pin');
  for (const required of ['LICENSE', SPECS]) {
    if (!Object.keys(files ?? {}).some((path) => path === required || path.startsWith(`${required}/`))) {
      problems.push(`UPSTREAM.json lists no ${required}`);
    }
  }

  const present = filesBelow(directory);
  const specs = new Map();
  for (const [path, blob] of Object.entries(files ?? {})) {
    if (!present.includes(path)) problems.push(`${path} is missing`);
    else if (blobId(read(path)) !== blob) problems.push(`${path} is not the upstream file`);
    else if (path.startsWith(`${SPECS}/`)) specs.set(path, read(path));
  }

  let shims = new Map();
  try {
    shims = createShims(specs, table);
  } catch (error) {
    problems.push(error.message);
  }
  for (const [path, text] of shims) {
    if (!present.includes(path)) problems.push(`${path} is missing`);
    else if (read(path).toString() !== text || !isShim(text)) problems.push(`${path} is not the generated shim`);
  }

  const known = new Set(['UPSTREAM.json', 'api.json', ...Object.keys(files ?? {}), ...shims.keys()]);
  for (const path of present) if (!known.has(path)) problems.push(`${path} does not belong here`);
  return problems;
}

if (import.meta.filename === process.argv[1]) {
  const problems = checkVendored();
  for (const problem of problems) console.error(`upstream: ${problem}`);
  if (problems.length > 0) {
    console.error('upstream: run node tools/upstream/sync.mjs; never edit upstream/ by hand.');
    process.exitCode = 1;
  } else {
    console.log(`upstream: the vendored files match ${project.upstream.commit}.`);
  }
}
