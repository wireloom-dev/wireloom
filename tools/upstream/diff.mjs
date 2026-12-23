#!/usr/bin/env node
// What changed between the pinned upstream commit and another one, as a list of work: the files
// grouped by the work packages that name them in their `upstream` field, each with its stories, then
// the additions and removals in the public surface, then the drift of the stylesheets.
//
//   node tools/upstream/diff.mjs <ref>        a tag (`@xyflow/react@13.1.0`), a branch or a commit id
//
// Upstream files are only read. The exit code is 0 whatever the difference is.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { epics, project, workPackages } from '../../plan/manifest.mjs';
import { workPackageOfStory } from '../plan/lib.mjs';
import { checkDrift } from '../styles/check-drift.mjs';
import { extractApi, isApiSource } from './api.mjs';
import { openUpstream } from './repository.mjs';

/** The upstream path of a manifest reference such as `system:utils/edges`. */
export function referencePath(reference, roots) {
  const colon = reference.indexOf(':');
  return posix.join(roots[reference.slice(0, colon)] ?? '', reference.slice(colon + 1)).replace(/\/$/, '');
}

/** `{ groups: [{ wp, changes }], unassigned }`. A change is in the group of every work package that names it. */
export function groupChanges(changes, packages, roots) {
  const assigned = new Set();
  const groups = [];
  for (const wp of packages) {
    const paths = wp.upstream.map((reference) => referencePath(reference, roots));
    const within = (file) => file && paths.some((path) => file === path || file.startsWith(`${path}/`));
    const own = changes.filter(({ path, from }) => within(path) || within(from));
    for (const change of own) assigned.add(change);
    if (own.length > 0) groups.push({ wp, changes: own });
  }
  return { groups, unassigned: changes.filter((change) => !assigned.has(change)) };
}

/** The surface as one line per fact, so two surfaces compare as sets. */
export function apiFacts(api) {
  const facts = new Set();
  for (const [name, { exports, flow, components = {}, instance = {} }] of Object.entries(api)) {
    for (const [item, kind] of Object.entries(exports)) facts.add(`${name}: export ${item} (${kind})`);
    const surfaces = flow ? [[flow.component, flow], ...Object.entries(components)] : [];
    for (const [component, { props, events = [] }] of surfaces) {
      for (const prop of props) facts.add(`${name}: prop ${component}.${prop}`);
      for (const event of events) facts.add(`${name}: event ${component}.${event}`);
    }
    for (const [member, kind] of Object.entries(instance)) facts.add(`${name}: instance ${kind} ${member}`);
  }
  return facts;
}

const isStylesheet = ({ path, from }) => [path, from].some((file) => /^packages\/.*\.css$/.test(file ?? ''));

/** Runs the drift check of tools/styles against the stylesheet sources of an upstream commit. */
function styleDrift(upstream, commit, check) {
  const directory = mkdtempSync(join(tmpdir(), 'upstream-styles-'));
  try {
    const sources = upstream.list(commit, 'packages', (path) => /^packages\/(system|react)\/src\/styles\/.*\.css$/.test(path));
    for (const [path, contents] of upstream.read(sources)) {
      const target = join(directory, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, contents);
    }
    return check({ upstream: join(directory, 'packages/react/src/styles') }).map(
      ({ file, kind, fact }) => `${file}: ${kind} in the fork: ${fact}`,
    );
  } catch (error) {
    return [`the stylesheets of this commit cannot be compared: ${error.message}`];
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** The report as lines; empty when nothing changed. */
export function report(ref, { upstream, pin, packages, stories, check = checkDrift }) {
  const before = upstream.fetch(pin.commit);
  const after = upstream.fetch(ref);
  const changes = upstream.changes(before, after);
  if (changes.length === 0) return [];

  const line = ({ status, path, from }) => {
    const byHand = [path, from].some((file) => file?.startsWith('packages/system/'));
    return `  ${status} ${from ? `${from} -> ` : ''}${path}${byHand ? '  [port by hand]' : ''}`;
  };
  const { groups, unassigned } = groupChanges(changes, packages, pin.roots);
  const lines = [`${changes.length} changed files, ${before.slice(0, 12)} -> ${after.slice(0, 12)}`];
  for (const { wp, changes: own } of groups) {
    lines.push('', `${wp.id} ${wp.title}`);
    for (const story of stories.filter(({ id }) => workPackageOfStory(id) === wp.id)) {
      lines.push(`  ${story.id} ${story.title}`);
    }
    lines.push(...own.map(line));
  }
  if (unassigned.length > 0) lines.push('', 'No work package names these', ...unassigned.map(line));

  const surface = (commit) => extractApi(upstream.read(upstream.list(commit, 'packages', isApiSource)));
  const [old, next] = [surface(before), surface(after)];
  const [oldFacts, nextFacts] = [apiFacts(old.api), apiFacts(next.api)];
  const added = [...nextFacts].filter((fact) => !oldFacts.has(fact));
  const removed = [...oldFacts].filter((fact) => !nextFacts.has(fact));
  lines.push('', `API: ${added.length} additions, ${removed.length} removals`);
  lines.push(...added.map((fact) => `  + ${fact}`), ...removed.map((fact) => `  - ${fact}`));
  lines.push(...next.problems.map((problem) => `  ? ${problem}`));

  if (changes.some(isStylesheet)) {
    const drift = styleDrift(upstream, after, check);
    lines.push('', `Stylesheets: ${drift.length} differences with the fork (tools/styles/check-drift.mjs)`);
    lines.push(...drift.map((difference) => `  ${difference}`));
  }
  return lines;
}

if (import.meta.filename === process.argv[1]) {
  const [ref, ...rest] = process.argv.slice(2);
  if (!ref || rest.length > 0) {
    console.error('usage: node tools/upstream/diff.mjs <tag, branch or commit id>');
    process.exit(2);
  }
  try {
    const lines = report(ref, {
      upstream: openUpstream({ url: project.upstream.repo }),
      pin: project.upstream,
      packages: workPackages,
      stories: epics.flatMap((epic) => epic.stories),
    });
    console.log(lines.length > 0 ? lines.join('\n') : `upstream diff: no changes between the pin and ${ref}.`);
  } catch (error) {
    console.error(`upstream diff: ${error.message}`);
    process.exitCode = 1;
  }
}
