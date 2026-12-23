#!/usr/bin/env node
// Verifies that a work package branch only touched paths it owns. Run before every push; CI runs
// it for every pull request. This is the mechanical half of "no collisions" (the other half is the
// overlap check in validate.mjs).
//
//   node tools/plan/check-ownership.mjs              infer the work package from the branch name
//   node tools/plan/check-ownership.mjs WP-110
//   node tools/plan/check-ownership.mjs WP-110 --base origin/main
//
// Allowed for an agent work package:     its `owns` patterns + its own files in the drop directories.
// Allowed for an integrator work package: the above + shared paths + files at the repository root.
import { git, isGolden, isOwnDropFile, loadManifest, mainRef, matchesPattern, normalize, ownersOf } from './lib.mjs';

const args = process.argv.slice(2);
const baseFlag = args.indexOf('--base');
const stop = (message) => {
  console.error(`ownership: ${message}`);
  process.exit(2);
};

const { workPackages, sharedPaths } = await loadManifest();

let id = args.find((arg) => /^WP-\d{3}$/.test(arg));
if (!id) {
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], { allowFailure: true }) ?? '';
  const match = /^wp\/(\d{3})-/.exec(branch);
  if (!match) stop(`branch "${branch}" is not a work package branch; pass the id explicitly.`);
  id = `WP-${match[1]}`;
}
const wp = workPackages.find((candidate) => candidate.id === id);
if (!wp) stop(`${id} is not in the manifest.`);

const base = baseFlag >= 0 ? args[baseFlag + 1] : mainRef();
if (!base) stop('no main branch to compare against.');
const mergeBase = git(['merge-base', base, 'HEAD'], { allowFailure: true }) ?? base;

const lines = (output) => (output ? output.split(/\r?\n/).filter(Boolean) : []);
const changed = new Set([
  ...lines(git(['diff', '--name-only', '--no-renames', mergeBase, 'HEAD'])),
  ...lines(git(['diff', '--name-only', '--no-renames', 'HEAD'])),
  ...lines(git(['ls-files', '--others', '--exclude-standard'])),
].map(normalize));

const allowed = (file) => {
  if (wp.owns.some((pattern) => matchesPattern(pattern, file))) return true;
  if (isOwnDropFile(file, wp) || isGolden(file)) return true;
  if (wp.role === 'integrator') {
    return !file.includes('/') || sharedPaths.some((pattern) => matchesPattern(pattern, file));
  }
  return false;
};

const violations = [...changed].filter((file) => !allowed(file)).sort();
if (violations.length === 0) {
  console.log(`ownership: ${id} touched ${changed.size} file(s), all inside its paths.`);
  process.exit(0);
}

console.error(`ownership: ${id} changed ${violations.length} file(s) it does not own:\n`);
for (const file of violations) {
  const owners = ownersOf(file, workPackages).filter((owner) => owner.id !== id);
  const shared = !file.includes('/') || sharedPaths.some((pattern) => matchesPattern(pattern, file));
  const reason = shared
    ? 'shared path (integrator only)'
    : owners.length > 0
      ? `owned by ${owners.map((owner) => owner.id).join(', ')}`
      : 'not owned by any work package (integrator only)';
  console.error(`  ${file}\n      ${reason}`);
}
console.error(
  `\nRevert these changes. If the change is really needed, describe it in plan/icr/${id}-<topic>.md ` +
    '(interface change request, see plan/PROTOCOL.md) and the integrator will make it.',
);
process.exit(1);
