// Shared helpers for the plan tooling. Plain Node ESM, no dependencies, so it runs before the
// workspace is bootstrapped (WP-000) and on any machine that has Node and git.
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Drop directories: any work package may ADD files here, provided the file name starts with its own
 * id (WP-110.md, WP-110-keyed-signals.md, ...). Two work packages can therefore never write the same
 * file, and nobody needs to edit a shared index.
 */
export const DROP_DIRS = ['plan/reports', 'plan/icr', 'docs/adr/proposed', '.changeset', 'e2e/parity/passing'];

export async function loadManifest() {
  return import(pathToFileURL(resolve(repoRoot, 'plan', 'manifest.mjs')).href);
}

export function normalize(path) {
  return path.replace(/\\/g, '/').replace(/^\.\//, '');
}

/**
 * Ownership patterns use a deliberately tiny grammar so that overlap is decidable by eye:
 *   - an exact file path:            packages/core/src/public-api.ts
 *   - a directory and all below it:  packages/core/src/lib/store/nodes/**
 */
export function parsePattern(pattern) {
  const value = normalize(pattern);
  if (value.endsWith('/**')) {
    const base = value.slice(0, -3);
    if (base.includes('*') || base === '') {
      throw new Error(`Unsupported ownership pattern "${pattern}": only a trailing "/**" is allowed.`);
    }
    return { kind: 'dir', base };
  }
  if (value.includes('*')) {
    throw new Error(`Unsupported ownership pattern "${pattern}": use an exact file path or "<dir>/**".`);
  }
  return { kind: 'file', base: value };
}

function isWithin(path, dir) {
  return path === dir || path.startsWith(`${dir}/`);
}

export function patternsOverlap(a, b) {
  const pa = parsePattern(a);
  const pb = parsePattern(b);
  if (pa.kind === 'file' && pb.kind === 'file') {
    return pa.base === pb.base;
  }
  if (pa.kind === 'dir' && pb.kind === 'dir') {
    return isWithin(pa.base, pb.base) || isWithin(pb.base, pa.base);
  }
  const dir = pa.kind === 'dir' ? pa : pb;
  const file = pa.kind === 'file' ? pa : pb;
  return isWithin(file.base, dir.base);
}

export function matchesPattern(pattern, file) {
  const parsed = parsePattern(pattern);
  const value = normalize(file);
  return parsed.kind === 'dir' ? isWithin(value, parsed.base) : value === parsed.base;
}

/** Every work package that must be merged before `id` can start (transitive). */
export function ancestorsOf(id, byId, cache = new Map()) {
  if (cache.has(id)) {
    return cache.get(id);
  }
  const result = new Set();
  cache.set(id, result);
  for (const dep of byId.get(id)?.deps ?? []) {
    result.add(dep);
    for (const ancestor of ancestorsOf(dep, byId, cache)) {
      result.add(ancestor);
    }
  }
  return result;
}

/**
 * The collision check. Two work packages may own overlapping paths only when one of them is a
 * (transitive) dependency of the other, because then they can never be in progress at the same time.
 * Returns the forbidden overlaps and the number of permitted ones.
 */
export function findCollisions(workPackages) {
  const byId = new Map(workPackages.map((wp) => [wp.id, wp]));
  const cache = new Map();
  const collisions = [];
  let allowed = 0;
  for (let i = 0; i < workPackages.length; i += 1) {
    for (let j = i + 1; j < workPackages.length; j += 1) {
      const a = workPackages[i];
      const b = workPackages[j];
      const related = ancestorsOf(a.id, byId, cache).has(b.id) || ancestorsOf(b.id, byId, cache).has(a.id);
      for (const pa of a.owns) {
        for (const pb of b.owns) {
          if (!patternsOverlap(pa, pb)) continue;
          if (related) allowed += 1;
          else collisions.push({ a: a.id, b: b.id, patternA: pa, patternB: pb });
        }
      }
    }
  }
  return { collisions, allowed };
}

/** Kahn topological sort. Returns { order, cyclic } where cyclic lists ids stuck in a cycle. */
export function topoSort(workPackages) {
  const indegree = new Map(workPackages.map((wp) => [wp.id, 0]));
  const dependents = new Map(workPackages.map((wp) => [wp.id, []]));
  for (const wp of workPackages) {
    for (const dep of wp.deps) {
      if (indegree.has(dep)) {
        indegree.set(wp.id, indegree.get(wp.id) + 1);
        dependents.get(dep).push(wp.id);
      }
    }
  }
  const queue = [...indegree].filter(([, n]) => n === 0).map(([id]) => id);
  const order = [];
  while (queue.length > 0) {
    const id = queue.shift();
    order.push(id);
    for (const next of dependents.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) {
        queue.push(next);
      }
    }
  }
  const cyclic = [...indegree].filter(([, n]) => n > 0).map(([id]) => id);
  return { order, cyclic };
}

/** Length of the longest dependency chain ending at each work package (0 = no dependencies). */
export function depthOf(workPackages) {
  const byId = new Map(workPackages.map((wp) => [wp.id, wp]));
  const depth = new Map();
  for (const id of topoSort(workPackages).order) {
    const deps = byId.get(id).deps;
    depth.set(id, deps.length === 0 ? 0 : Math.max(...deps.map((dep) => depth.get(dep) ?? 0)) + 1);
  }
  return depth;
}

export function branchName(wp) {
  return `wp/${wp.id.slice(3)}-${wp.slug}`;
}

export function fileName(wp) {
  return `${wp.id}-${wp.slug}.md`;
}

export function reportPath(wp) {
  return `plan/reports/${wp.id}.md`;
}

export function git(args, { allowFailure = false } = {}) {
  try {
    return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    if (allowFailure) {
      return null;
    }
    throw error;
  }
}

/** The ref that represents "merged": the remote main when there is one, otherwise local main. */
export function mainRef() {
  for (const ref of ['refs/remotes/origin/main', 'refs/heads/main']) {
    if (git(['rev-parse', '--verify', '--quiet', ref], { allowFailure: true })) {
      return ref;
    }
  }
  return null;
}

export function hasRemote(name = 'origin') {
  return (git(['remote'], { allowFailure: true }) ?? '').split(/\r?\n/).includes(name);
}

const lines = (output) => (output ? output.split(/\r?\n/).filter(Boolean) : []);

/** Every local work package branch and every remote-tracking ref, in one git call. */
function candidateClaimRefs() {
  return lines(git(['for-each-ref', '--format=%(refname)', 'refs/heads/wp', 'refs/remotes'], { allowFailure: true }));
}

/** Branch refs (local and remote) that claim the given work package, e.g. refs/heads/wp/110-node-rendering. */
export function claimRefs(wp, refs = candidateClaimRefs()) {
  const wanted = branchName(wp);
  return refs.filter((ref) => ref === `refs/heads/${wanted}` || (ref.startsWith('refs/remotes/') && ref.endsWith(`/${wanted}`)));
}

/**
 * Live status of every work package, derived only from git:
 *   done     its report file exists on main
 *   claimed  a branch wp/<number>-<slug> exists (locally or on a remote)
 *   ready    every dependency is done and nobody has claimed it
 *   blocked  at least one dependency is not done
 */
export function planStatus(workPackages) {
  // Two git calls in total, however many work packages there are.
  const main = mainRef();
  const reportsOnMain = new Set(
    main === null ? [] : lines(git(['ls-tree', '-r', '--name-only', main, 'plan/reports'], { allowFailure: true })),
  );
  const candidates = candidateClaimRefs();
  const done = new Set(workPackages.filter((wp) => reportsOnMain.has(reportPath(wp))).map((wp) => wp.id));
  const status = new Map();
  for (const wp of workPackages) {
    const missing = wp.deps.filter((dep) => !done.has(dep));
    const refs = done.has(wp.id) ? [] : claimRefs(wp, candidates);
    let state = 'blocked';
    if (done.has(wp.id)) state = 'done';
    else if (refs.length > 0) state = 'claimed';
    else if (missing.length === 0) state = 'ready';
    status.set(wp.id, { state, missing, refs });
  }
  return status;
}

/** True when `file` is a drop-directory file that belongs to the work package (named after its id). */
export function isOwnDropFile(file, wp) {
  const value = normalize(file);
  return DROP_DIRS.some((dir) => {
    if (!value.startsWith(`${dir}/`)) return false;
    const name = value.slice(dir.length + 1);
    return !name.includes('/') && (name === `${wp.id}.md` || name.startsWith(`${wp.id}.`) || name.startsWith(`${wp.id}-`));
  });
}

export function ownersOf(file, workPackages) {
  return workPackages.filter((wp) => wp.owns.some((pattern) => matchesPattern(pattern, file)));
}
