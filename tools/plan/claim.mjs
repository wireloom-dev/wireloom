#!/usr/bin/env node
// Claims a work package. The claim IS the branch: creating wp/<number>-<slug> is atomic in git, so
// two agents can never both succeed. No lock file, no shared status document.
//
//   node tools/plan/claim.mjs WP-110                 create the branch from main
//   node tools/plan/claim.mjs WP-110 --worktree      also create .worktrees/WP-110 checked out on it
//   node tools/plan/claim.mjs WP-110 --push          also publish the claim to origin (needed when
//                                                    agents work on different machines)
//   node tools/plan/claim.mjs WP-110 --as <name>     who is claiming (recorded in the claim commit)
//   node tools/plan/claim.mjs WP-000 --integrator    required for integrator work packages
//   node tools/plan/claim.mjs WP-110 --force         claim although a dependency is not done yet
//
// The branch starts with one empty commit that names the claimant. Because that commit is unique,
// a second agent pushing the same branch name is rejected by the remote instead of silently
// succeeding with an identical ref.
//
// The claim commit follows the repository's signing policy: it is signed when commit.gpgsign is on.
import { branchName, fileName, git, hasRemote, loadManifest, mainRef, planStatus, repoRoot } from './lib.mjs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

const args = process.argv.slice(2);
const id = args.find((arg) => /^WP-\d{3}$/.test(arg));
const flag = (name) => args.includes(name);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const stop = (message) => {
  console.error(`claim: ${message}`);
  process.exit(1);
};

if (!id) {
  stop('usage: node tools/plan/claim.mjs WP-123 [--worktree] [--push] [--as <name>] [--integrator] [--force]');
}

const { workPackages } = await loadManifest();
const wp = workPackages.find((candidate) => candidate.id === id);
if (!wp) stop(`${id} is not in the manifest.`);

const remote = hasRemote('origin');
if (remote) git(['fetch', '--prune', 'origin'], { allowFailure: true });

const main = mainRef();
if (!main) stop('there is no main branch yet.');

const status = planStatus(workPackages).get(id);
if (status.state === 'done') stop(`${id} is already done (its report is on main).`);
if (status.state === 'claimed') stop(`${id} is already claimed: ${status.refs.join(', ')}.`);
if (status.state === 'blocked' && !flag('--force')) {
  stop(`${id} is blocked by ${status.missing.join(', ')}. Pick something from: node tools/plan/board.mjs --ready`);
}
if (wp.role === 'integrator' && !flag('--integrator')) {
  stop(`${id} is an integrator work package. Pass --integrator only if you are the integrator.`);
}

const branch = branchName(wp);
const claimant = option('--as') ?? process.env.AGENT_NAME ?? 'unnamed-agent';
// The random id makes every claim commit unique, even two made by the same name in the same instant.
const message = `chore(${id}): claim by ${claimant}\n\nClaimed at ${new Date().toISOString()}. Claim id: ${randomUUID()}.`;

// Build the claim commit without touching the current working tree or HEAD. `git commit-tree` is
// plumbing and ignores commit.gpgsign, so the signing policy is applied here explicitly.
const tree = git(['rev-parse', `${main}^{tree}`]);
const parent = git(['rev-parse', main]);
const sign = git(['config', '--type=bool', '--get', 'commit.gpgsign'], { allowFailure: true }) === 'true';
let commit;
try {
  commit = git(['commit-tree', tree, '-p', parent, ...(sign ? ['-S'] : []), '-m', message]);
} catch (error) {
  const detail = String(error.stderr ?? error.message).trim();
  stop(
    sign
      ? `could not sign the claim commit (commit.gpgsign is on). Nothing was claimed. Fix signing and retry.\n${detail}`
      : `could not create the claim commit.\n${detail}`,
  );
}
try {
  // The all-zero old value means "create only": git refuses if the ref already exists. This is the lock.
  git(['update-ref', `refs/heads/${branch}`, commit, '0'.repeat(40)]);
} catch {
  stop(`${branch} already exists. Someone else claimed ${id} a moment ago.`);
}

if (flag('--push')) {
  if (!remote) stop('--push was given but there is no "origin" remote. The local claim was created.');
  try {
    git(['push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`]);
  } catch {
    git(['update-ref', '-d', `refs/heads/${branch}`]);
    stop(`origin already has ${branch}. Someone else claimed ${id}; the local claim was removed.`);
  }
}

if (flag('--worktree')) {
  const path = join('.worktrees', id);
  git(['worktree', 'add', path, branch]);
  console.log(`worktree: ${join(repoRoot, path)}`);
}

console.log(`claimed ${id} on ${branch}${flag('--push') ? ' (published to origin)' : ''}`);
console.log(`brief:   plan/work-packages/${fileName(wp)}`);
if (!flag('--worktree')) console.log(`next:    git switch ${branch}`);
if (remote && !flag('--push')) console.log('note:    the claim is local. Use --push when agents work on different machines.');
