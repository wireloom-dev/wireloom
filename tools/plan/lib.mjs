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

/**
 * API goldens are generated from the build (`pnpm api:update`), so whoever changes an export commits
 * them: the exception to path ownership. A merge conflict in one is solved by generating it again.
 */
export const isGolden = (file) => /^api\/[^/]+\.api\.md$/.test(normalize(file));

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

// ---------------------------------------------------------------------------------------------
// Stories: the requirement layer
// ---------------------------------------------------------------------------------------------

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** `US-111-02` -> `WP-111`; null when the id does not have that shape. */
export function workPackageOfStory(storyId) {
  const match = /^US-(\d{3})-\d{2}$/.exec(storyId ?? '');
  return match ? `WP-${match[1]}` : null;
}

/**
 * Upstream test references are `file › describe › … › test`. `inner` is within `outer` when it is
 * the same reference or names something inside it (a test inside a describe, a describe inside a file).
 */
export function parityWithin(inner, outer) {
  return inner === outer || inner.startsWith(`${outer} › `);
}

/** The upstream tests a story names. Authors may write one reference or a list. */
export function parityRefs(story) {
  return [story.parity ?? []].flat();
}

/** The sentence a story stands for. */
export function storySentence(story, personas) {
  return `As ${personas[story.as] ?? story.as}, I want ${story.want}, so that ${story.so}.`;
}

/**
 * Checks epics and stories against the work packages. Pure: returns a list of problems.
 *
 *   - every story is well formed and belongs to exactly one work package (its id says which);
 *   - every work package belongs to exactly one epic and has at least one story, so "done" always
 *     has a meaning somebody outside the code can check;
 *   - an upstream test named by a story is claimed by the story's work package, and every upstream
 *     test a work package claims is the evidence for at least one of its stories.
 */
export function checkStories({ epics, personas, storyKinds, workPackages }) {
  const problems = [];
  const byId = new Map(workPackages.map((wp) => [wp.id, wp]));
  const epicOf = new Map();
  const storiesOf = new Map(workPackages.map((wp) => [wp.id, []]));
  const seenEpicIds = new Set();
  const seenEpicSlugs = new Set();
  const seenStoryIds = new Set();

  for (const epic of epics) {
    const at = `epic ${epic.slug ?? epic.id ?? '(unnamed)'}`;
    if (!/^E\d{2}$/.test(epic.id ?? '')) problems.push(`${at}: id must look like E07.`);
    if (seenEpicIds.has(epic.id)) problems.push(`${at}: duplicate id ${epic.id}.`);
    seenEpicIds.add(epic.id);
    if (!KEBAB.test(epic.slug ?? '')) problems.push(`${at}: slug must be kebab-case.`);
    if (seenEpicSlugs.has(epic.slug)) problems.push(`${at}: duplicate slug.`);
    seenEpicSlugs.add(epic.slug);
    for (const key of ['title', 'goal']) {
      if (!isText(epic[key])) problems.push(`${at}: "${key}" is required.`);
    }
    const members = Array.isArray(epic.workPackages) ? epic.workPackages : [];
    if (members.length === 0) problems.push(`${at}: "workPackages" must list at least one work package.`);
    for (const id of members) {
      if (!byId.has(id)) problems.push(`${at}: lists ${id}, which is not in the manifest.`);
      else if (epicOf.has(id)) problems.push(`${id}: listed by two epics, ${epicOf.get(id)} and ${epic.slug}.`);
      else epicOf.set(id, epic.slug);
    }
    if (!Array.isArray(epic.stories)) {
      problems.push(`${at}: "stories" must be an array.`);
      continue;
    }

    for (const story of epic.stories) {
      const where = `${story.id ?? '(story without id)'} in ${epic.slug ?? epic.id}`;
      const wpId = workPackageOfStory(story.id);
      if (wpId === null) {
        problems.push(`${where}: id must look like US-111-02 (the number of its work package, then a sequence).`);
        continue;
      }
      if (seenStoryIds.has(story.id)) problems.push(`${where}: duplicate story id.`);
      seenStoryIds.add(story.id);
      if (!byId.has(wpId)) {
        problems.push(`${where}: there is no ${wpId}.`);
      } else {
        storiesOf.get(wpId).push(story);
        if (!members.includes(wpId)) problems.push(`${where}: ${wpId} is not one of the work packages of this epic.`);
      }
      if (!(story.as in personas)) problems.push(`${where}: "as" must be one of ${Object.keys(personas).join(', ')}.`);
      if (!(story.kind in storyKinds)) problems.push(`${where}: "kind" must be one of ${Object.keys(storyKinds).join(', ')}.`);
      for (const key of ['title', 'want', 'so']) {
        if (!isText(story[key])) problems.push(`${where}: "${key}" is required.`);
        else if (/[.!?]$/.test(story[key].trim())) problems.push(`${where}: "${key}" is a phrase inside a sentence; drop the punctuation at its end.`);
      }
      if (!Array.isArray(story.acceptance) || story.acceptance.length === 0) {
        problems.push(`${where}: "acceptance" needs at least one criterion.`);
      } else {
        for (const criterion of story.acceptance) {
          if (!isText(criterion)) problems.push(`${where}: an acceptance criterion is empty.`);
          else if (!criterion.trim().endsWith('.')) problems.push(`${where}: an acceptance criterion is a full sentence and ends with a full stop: "${criterion.slice(0, 60)}".`);
        }
      }
      if (!parityRefs(story).every(isText)) problems.push(`${where}: "parity" must be an upstream test reference or a list of them.`);
      if (story.notes !== undefined && !isText(story.notes)) problems.push(`${where}: "notes" must be text when present.`);
    }
  }

  for (const wp of workPackages) {
    if (!epicOf.has(wp.id)) problems.push(`${wp.id}: belongs to no epic.`);
    const stories = storiesOf.get(wp.id);
    if (stories.length === 0) problems.push(`${wp.id}: has no story, so nobody can say what "done" gives a user.`);
    const claims = wp.parity ?? [];
    const named = stories.flatMap((story) => parityRefs(story).filter(isText).map((ref) => ({ ref, story })));
    for (const { ref, story } of named) {
      if (!claims.some((claim) => parityWithin(ref, claim))) {
        problems.push(`${story.id}: names the upstream test "${ref}", which ${wp.id} does not claim in its "parity" list.`);
      }
    }
    for (const claim of claims) {
      if (stories.length > 0 && !named.some(({ ref }) => parityWithin(ref, claim))) {
        problems.push(`${wp.id}: claims the upstream test "${claim}", but none of its stories names it.`);
      }
    }
  }
  return problems;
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
