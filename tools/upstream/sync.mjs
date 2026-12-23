#!/usr/bin/env node
// Brings `upstream/` to the commit pinned in plan/manifest/project.mjs:
//
//   upstream/LICENSE, upstream/tests/playwright/e2e/**   copied unchanged
//   upstream/packages/**                                 generated import shims, see shims.json
//   upstream/api.json                                    the public surface, see api.mjs
//   upstream/UPSTREAM.json                               the pin, and the git blob id of every copied file
//
//   node tools/upstream/sync.mjs
//
// Upstream files are read from a git cache outside the repository and written as bytes; none of them
// is imported or run. Running it again changes nothing.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { project } from '../../plan/manifest.mjs';
import { extractApi, isApiSource, PACKAGES } from './api.mjs';
import { openUpstream, root } from './repository.mjs';
import { createShims, readShimTable } from './shims.mjs';

export const SPECS = 'tests/playwright/e2e';
export const UPSTREAM = join(root, 'upstream');

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** Every file below a directory, as sorted paths with forward slashes. */
export function filesBelow(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
}

/** What `upstream/` has to contain for a pin (`{ repo, commit, versions }`), as `path -> contents`. */
export function vendoredFiles({ repo, commit, versions }, { upstream, table = readShimTable() }) {
  upstream.fetch(commit);
  const copied = new Map([...upstream.list(commit, 'LICENSE'), ...upstream.list(commit, SPECS)]);
  if (!copied.has('LICENSE')) throw new Error('upstream has no LICENSE at the pin');
  const contents = upstream.read(copied);
  const specs = new Map([...contents].filter(([path]) => path !== 'LICENSE'));
  if (specs.size === 0) throw new Error(`upstream has no ${SPECS} at the pin`);

  const manifests = upstream.read(upstream.list(commit, 'packages', (path) => /^packages\/\w+\/package.json$/.test(path)));
  const published = [...manifests.values()].map((file) => JSON.parse(file.toString()));
  for (const name of Object.keys(PACKAGES)) {
    const version = published.find((manifest) => manifest.name === name)?.version;
    if (version !== versions[name]) {
      throw new Error(`${name} is ${version ?? 'missing'} at the pin; project.mjs says ${versions[name]}`);
    }
  }

  const { api, problems } = extractApi(upstream.read(upstream.list(commit, 'packages', isApiSource)));
  if (problems.length > 0) throw new Error(`the public surface is incomplete:\n  ${problems.join('\n  ')}`);

  return new Map([
    ...contents,
    ...createShims(specs, table),
    ['api.json', json({ commit, packages: api })],
    ['UPSTREAM.json', json({ repo, commit, versions, files: Object.fromEntries(copied) })],
  ]);
}

/** Makes `directory` contain exactly `files`. Returns the paths it wrote or removed. */
export function writeExactly(directory, files) {
  const changed = [];
  for (const path of filesBelow(directory)) {
    if (files.has(path)) continue;
    rmSync(join(directory, path));
    changed.push(path);
  }
  for (const [path, contents] of files) {
    const target = join(directory, path);
    const bytes = Buffer.from(contents);
    if (existsSync(target) && readFileSync(target).equals(bytes)) continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    changed.push(path);
  }
  return changed;
}

if (import.meta.filename === process.argv[1]) {
  try {
    const files = vendoredFiles(project.upstream, { upstream: openUpstream({ url: project.upstream.repo }) });
    const changed = writeExactly(UPSTREAM, files);
    for (const path of changed) console.log(`upstream/${path}`);
    console.log(`upstream sync: ${files.size} files at ${project.upstream.commit}, ${changed.length} changed.`);
  } catch (error) {
    console.error(`upstream sync: ${error.message}`);
    process.exitCode = 1;
  }
}
