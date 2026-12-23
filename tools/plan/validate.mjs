#!/usr/bin/env node
// Validates plan/manifest.mjs. Run before every render and in CI.
//
//   node tools/plan/validate.mjs                      structural checks (no network, no upstream)
//   node tools/plan/validate.mjs --upstream <dir>     also verify every upstream reference, parity
//                                                     test title, example and API name against a
//                                                     checkout of xyflow at the pinned commit
//
// Upstream files are only read as text. Nothing from the checkout is imported or executed.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ancestorsOf, checkStories, depthOf, findCollisions, loadManifest, parityRefs, parsePattern, patternsOverlap, topoSort } from './lib.mjs';

const args = process.argv.slice(2);
const upstreamFlag = args.indexOf('--upstream');
const upstreamDir = upstreamFlag >= 0 ? args[upstreamFlag + 1] : null;

const errors = [];
const warnings = [];
const error = (message) => errors.push(message);
const warn = (message) => warnings.push(message);

const { project, waves, milestones, sharedPaths, sizes, workPackages, features, epics, personas, storyKinds } = await loadManifest();
const byId = new Map(workPackages.map((wp) => [wp.id, wp]));

// ---------------------------------------------------------------------------------------------
// 1. Shape of every work package
// ---------------------------------------------------------------------------------------------
const ROLES = new Set(['agent', 'integrator']);
const seenIds = new Set();
const seenSlugs = new Set();
const waveIds = new Set(waves.map((wave) => wave.id));
const milestoneIds = new Set(milestones.map((milestone) => milestone.id));

for (const wp of workPackages) {
  const at = wp.id ?? '(missing id)';
  if (!/^WP-\d{3}$/.test(wp.id ?? '')) error(`${at}: id must look like WP-123.`);
  if (seenIds.has(wp.id)) error(`${at}: duplicate id.`);
  seenIds.add(wp.id);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(wp.slug ?? '')) error(`${at}: slug must be kebab-case.`);
  if (seenSlugs.has(wp.slug)) error(`${at}: duplicate slug "${wp.slug}".`);
  seenSlugs.add(wp.slug);
  if (!waveIds.has(wp.wave)) error(`${at}: unknown wave ${wp.wave}.`);
  if (!milestoneIds.has(wp.milestone)) error(`${at}: unknown milestone ${wp.milestone}.`);
  if (!(wp.size in sizes)) error(`${at}: size must be one of ${Object.keys(sizes).join(', ')}.`);
  if (!ROLES.has(wp.role)) error(`${at}: role must be agent or integrator.`);
  if (wp.size === 'XL' && wp.role !== 'integrator') error(`${at}: XL work packages are integrator-only; split it.`);
  for (const key of ['title', 'kind', 'summary']) {
    if (typeof wp[key] !== 'string' || wp[key].trim() === '') error(`${at}: "${key}" is required.`);
  }
  for (const key of ['deps', 'owns', 'upstream', 'deliverables', 'acceptance', 'notes']) {
    if (!Array.isArray(wp[key])) error(`${at}: "${key}" must be an array.`);
  }
  for (const key of ['owns', 'deliverables', 'acceptance']) {
    if (Array.isArray(wp[key]) && wp[key].length === 0) error(`${at}: "${key}" must not be empty.`);
  }
}

// ---------------------------------------------------------------------------------------------
// 2. Dependency graph
// ---------------------------------------------------------------------------------------------
for (const wp of workPackages) {
  for (const dep of wp.deps ?? []) {
    if (dep === wp.id) error(`${wp.id}: depends on itself.`);
    const target = byId.get(dep);
    if (!target) {
      error(`${wp.id}: unknown dependency ${dep}.`);
    } else if (target.wave > wp.wave) {
      error(`${wp.id} (wave ${wp.wave}) depends on ${dep} (wave ${target.wave}): a dependency cannot be in a later wave.`);
    }
  }
  if (wp.id !== 'WP-000' && (wp.deps ?? []).length === 0) error(`${wp.id}: only WP-000 may have no dependencies.`);
}
const { cyclic } = topoSort(workPackages);
if (cyclic.length > 0) error(`Dependency cycle through: ${cyclic.join(', ')}.`);

// A work package that claims upstream tests records them in the ratchet of the parity harness,
// so the harness has to exist before it starts.
const harness = project.parityHarness;
if (!byId.has(harness)) {
  error(`project.parityHarness names ${harness}, which is not in the manifest.`);
} else if (cyclic.length === 0) {
  const ancestorCache = new Map();
  for (const wp of workPackages) {
    if ((wp.parity ?? []).length > 0 && wp.id !== harness && !ancestorsOf(wp.id, byId, ancestorCache).has(harness)) {
      error(`${wp.id}: claims upstream tests but does not depend on ${harness}, the harness that runs them.`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// 3. Ownership: the collision check
// ---------------------------------------------------------------------------------------------
for (const pattern of sharedPaths) {
  try {
    parsePattern(pattern);
  } catch (cause) {
    error(`sharedPaths: ${cause.message}`);
  }
}
for (const wp of workPackages) {
  for (const pattern of wp.owns ?? []) {
    try {
      const parsed = parsePattern(pattern);
      if (wp.role === 'agent' && parsed.kind === 'file' && !parsed.base.includes('/')) {
        error(`${wp.id}: "${pattern}" is a file at the repository root; root files are integrator-only.`);
      }
    } catch (cause) {
      error(`${wp.id}: ${cause.message}`);
      continue;
    }
    if (wp.role === 'agent') {
      for (const shared of sharedPaths) {
        if (patternsOverlap(pattern, shared)) error(`${wp.id}: owns "${pattern}", which overlaps the shared path "${shared}".`);
      }
    }
  }
}

let overlapsAllowed = 0;
if (cyclic.length === 0) {
  try {
    const { collisions, allowed } = findCollisions(workPackages);
    overlapsAllowed = allowed;
    for (const { a, b, patternA, patternB } of collisions) {
      error(
        `COLLISION: ${a} ("${patternA}") and ${b} ("${patternB}") overlap but could run at the same time. ` +
          'Make one depend on the other or split the path.',
      );
    }
  } catch {
    // An unparsable ownership pattern was already reported above; fix it and the check runs.
  }
}

// ---------------------------------------------------------------------------------------------
// 4. Parity matrix
// ---------------------------------------------------------------------------------------------
const featureGroupIds = new Set();
for (const group of features) {
  if (featureGroupIds.has(group.id)) error(`features: duplicate group "${group.id}".`);
  featureGroupIds.add(group.id);
  const seenRows = new Set();
  for (const row of group.rows) {
    if (!byId.has(row.wp)) error(`features/${group.id}: "${row.upstream}" points to unknown ${row.wp}.`);
    if (!row.upstream || !row.angular) error(`features/${group.id}: a row is missing "upstream" or "angular".`);
    if (seenRows.has(row.upstream)) error(`features/${group.id}: duplicate row "${row.upstream}".`);
    seenRows.add(row.upstream);
  }
}

// ---------------------------------------------------------------------------------------------
// 5. Epics and stories
// ---------------------------------------------------------------------------------------------
for (const problem of checkStories({ epics, personas, storyKinds, workPackages })) error(problem);
const stories = epics.flatMap((epic) => epic.stories);

// ---------------------------------------------------------------------------------------------
// 6. Upstream verification (optional)
// ---------------------------------------------------------------------------------------------
let upstreamChecks = 0;
if (upstreamDir) {
  if (!existsSync(upstreamDir)) {
    error(`--upstream: "${upstreamDir}" does not exist.`);
  } else {
    verifyUpstream(upstreamDir);
  }
}

function verifyUpstream(dir) {
  const roots = project.upstream.roots;
  const read = (relative) => readFileSync(join(dir, relative), 'utf8');

  try {
    const head = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    if (head !== project.upstream.commit) {
      warn(`Upstream checkout is at ${head}, the manifest pins ${project.upstream.commit}.`);
    }
  } catch {
    warn('Upstream directory is not a git checkout; the pinned commit could not be confirmed.');
  }

  // 6a. Every `prefix:path` reference exists.
  for (const wp of workPackages) {
    for (const ref of wp.upstream) {
      const separator = ref.indexOf(':');
      const prefix = ref.slice(0, separator);
      const path = ref.slice(separator + 1);
      if (separator < 0 || !(prefix in roots)) {
        error(`${wp.id}: upstream reference "${ref}" needs one of the prefixes ${Object.keys(roots).join(', ')}.`);
        continue;
      }
      upstreamChecks += 1;
      if (!existsSync(join(dir, roots[prefix], path))) error(`${wp.id}: upstream reference "${ref}" does not exist at the pin.`);
    }
  }

  // 6b. Parity references, of work packages and of stories: the spec file exists and every title
  //     occurs in it as a string literal.
  const specDir = join(dir, roots.tests);
  const specFiles = readdirSync(specDir).filter((name) => name.endsWith('.spec.ts'));
  const specSource = new Map();
  const referencedSpecs = new Set();
  const verifyParity = (owner, entry) => {
    const [file, ...titles] = entry.split(' › ');
    upstreamChecks += 1;
    if (!specFiles.includes(file)) {
      error(`${owner}: parity reference "${entry}" names a spec file that does not exist.`);
      return;
    }
    if (!specSource.has(file)) specSource.set(file, readFileSync(join(specDir, file), 'utf8'));
    const source = specSource.get(file);
    for (const title of titles) {
      const found = [`'${title}'`, `"${title}"`, `\`${title}\``].some((literal) => source.includes(literal));
      if (!found) error(`${owner}: parity title "${title}" was not found in ${file}.`);
    }
  };
  for (const wp of workPackages) {
    for (const ref of wp.upstream) {
      if (ref.startsWith('tests:') && ref.endsWith('.spec.ts')) referencedSpecs.add(ref.slice('tests:'.length));
    }
    for (const entry of wp.parity ?? []) {
      referencedSpecs.add(entry.split(' › ')[0]);
      verifyParity(wp.id, entry);
    }
  }
  for (const story of stories) {
    for (const entry of parityRefs(story)) {
      if (typeof entry === 'string') verifyParity(story.id, entry);
    }
  }
  for (const file of specFiles) {
    if (!referencedSpecs.has(file)) error(`Upstream spec ${file} is not claimed by any work package.`);
  }

  // 6c. Examples: each exists, each React example is ported exactly once.
  const exampleDir = { react: 'react/src/examples', vue: 'vue/src' };
  const assigned = new Map();
  for (const wp of workPackages) {
    for (const example of wp.examples ?? []) {
      upstreamChecks += 1;
      const base = exampleDir[example.from];
      if (!base || !existsSync(join(dir, roots.examples, base, example.name))) {
        error(`${wp.id}: example ${example.from}/${example.name} does not exist upstream.`);
      }
      const key = `${example.from}/${example.name}`;
      if (assigned.has(key)) error(`Example ${key} is assigned to both ${assigned.get(key)} and ${wp.id}.`);
      assigned.set(key, wp.id);
    }
  }
  const reactExamples = readdirSync(join(dir, roots.examples, exampleDir.react)).filter((name) =>
    statSync(join(dir, roots.examples, exampleDir.react, name)).isDirectory(),
  );
  for (const name of reactExamples) {
    if (!assigned.has(`react/${name}`)) error(`Upstream React example "${name}" is not assigned to any work package.`);
  }

  // 6d. API names: the matrix must list exactly what upstream exposes.
  const membersOf = (source, startPattern) => {
    const lines = source.split(/\r?\n/);
    const start = lines.findIndex((line) => startPattern.test(line));
    if (start < 0) return null;
    const names = [];
    let indent = null;
    for (let index = start + 1; index < lines.length; index += 1) {
      const line = lines[index];
      if (/^\S/.test(line) && /^[})]/.test(line)) break;
      const match = /^(\s+)(\w+)\??\s*:/.exec(line);
      if (!match) continue;
      indent ??= match[1].length;
      if (match[1].length === indent) names.push(match[2]);
    }
    return names;
  };
  const compare = (label, groupId, upstreamNames) => {
    const group = features.find((candidate) => candidate.id === groupId);
    if (!upstreamNames) {
      error(`${label}: could not locate the upstream declaration; update the extractor in validate.mjs.`);
      return;
    }
    const ours = new Set(group.rows.map((row) => row.upstream));
    const theirs = new Set(upstreamNames);
    upstreamChecks += theirs.size;
    for (const name of theirs) if (!ours.has(name)) error(`${label}: upstream "${name}" is missing from features/${groupId}.`);
    for (const name of ours) if (!theirs.has(name)) error(`${label}: features/${groupId} lists "${name}", which upstream does not have.`);
  };

  compare('Flow props', 'flow-props', membersOf(read(join(roots.react, 'types/component-props.ts')), /^export interface ReactFlowProps\b/));

  const instanceSource = read(join(roots.react, 'types/instance.ts'));
  const generalSource = read(join(roots.react, 'types/general.ts'));
  const instanceNames = [
    membersOf(instanceSource, /^export type GeneralHelpers\b/),
    membersOf(generalSource, /^export type ViewportHelperFunctions\b/),
    membersOf(instanceSource, /^\s*ViewportHelperFunctions & \{/),
  ];
  compare('Instance', 'instance', instanceNames.includes(null) ? null : instanceNames.flat());

  const hookNames = new Set(
    read(join(roots.react, 'index.ts'))
      .replace(/from\s+['"][^'"]+['"]/g, '')
      .match(/\b(?:experimental_)?use[A-Z]\w*/g) ?? [],
  );
  compare('Hooks', 'hooks', [...hookNames]);
}

// ---------------------------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------------------------
const depth = depthOf(workPackages);
const widthByDepth = new Map();
for (const wp of workPackages) widthByDepth.set(depth.get(wp.id), (widthByDepth.get(depth.get(wp.id)) ?? 0) + 1);

for (const message of warnings) console.warn(`warning: ${message}`);
if (errors.length > 0) {
  for (const message of errors) console.error(`error: ${message}`);
  console.error(`\nplan: ${errors.length} error(s).`);
  process.exit(1);
}

const agents = workPackages.filter((wp) => wp.role === 'agent').length;
const rows = features.reduce((total, group) => total + group.rows.length, 0);
console.log(`plan: OK`);
console.log(`  work packages : ${workPackages.length} (${agents} agent, ${workPackages.length - agents} integrator)`);
console.log(`  dependency DAG: acyclic, ${Math.max(...depth.values()) + 1} levels, widest level ${Math.max(...widthByDepth.values())} in parallel`);
console.log(`  ownership     : no collisions (${overlapsAllowed} overlaps, all between a work package and one of its ancestors)`);
console.log(`  parity matrix : ${rows} rows in ${features.length} groups`);
const byKind = Object.keys(storyKinds).map((kind) => `${stories.filter((story) => story.kind === kind).length} ${kind}`);
console.log(`  stories       : ${stories.length} in ${epics.length} epics (${byKind.join(', ')}); every work package has at least one`);
if (upstreamDir) console.log(`  upstream      : ${upstreamChecks} references verified against ${project.upstream.commit.slice(0, 12)}`);
