// What the release workflow asks before it publishes, and what it writes down. Nothing here publishes.
//
//   node tools/build/release.mjs check --confirm "publish 1.0.0"    is the workspace ready for this release?
//   node tools/build/release.mjs plan                               dist/release/plan.json and notes.md
//   node tools/build/release.mjs approval <environment.json>        does the environment need an approval?
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { packAll, RELEASE } from './pack.mjs';
import { PACKAGES } from './packages.mjs';
import { root } from './run.mjs';

/** The three that carry one version and are always released together. */
export const LAYERS = ['kernel', 'primitives', 'core'];

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** `[{ pkg, name, version, private }]` of the source manifests. */
export function readPackages(directory = root) {
  return PACKAGES.map((pkg) => {
    const { name, version, private: hidden } = json(join(directory, 'packages', pkg, 'package.json'));
    return { pkg, name, version, private: hidden === true };
  });
}

/** The changesets that `changeset version` has not used up yet. */
export function pendingChangesets(directory = root) {
  // In a release candidate Changesets moves what it has used into `.changeset/pre`.
  return readdirSync(join(directory, '.changeset'))
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .map((file) => basename(file, '.md'));
}

/** A release candidate goes to `next`, so `npm install` without a tag never takes it. */
export const distTag = (version) => (version.includes('-') ? 'next' : 'latest');

/** Why this workspace must not be published as the person confirmed it. */
export function releaseProblems({ confirm, packages, changesets }) {
  const problems = [];
  const layers = packages.filter((entry) => LAYERS.includes(entry.pkg));
  const version = layers[0]?.version;
  if (layers.length !== LAYERS.length || layers.some((entry) => entry.version !== version)) {
    problems.push(`kernel, primitives and core differ: ${layers.map((e) => `${e.pkg} ${e.version}`).join(', ')}`);
  }
  if (layers.some((entry) => entry.private)) problems.push('kernel, primitives and core must not be private');
  const others = packages.filter((entry) => !entry.private && entry.version !== version);
  problems.push(...others.map((entry) => `${entry.name} is ${entry.version}, not ${version}`));
  if (version === '0.0.0') problems.push('nothing has been versioned: run pnpm release:version and commit');
  if (changesets.length > 0) problems.push(`${changesets.length} changesets are not versioned yet`);
  if (confirm !== `publish ${version}`) problems.push(`the confirmation must read exactly "publish ${version}"`);
  return problems;
}

/** The section of one version in a changelog that Changesets wrote. */
export function changelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(`## ${version}`);
  if (start < 0) return '';
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines
    .slice(start + 1, end < 0 ? lines.length : end)
    .join('\n')
    .trim();
}

/** The notes of the GitHub release: one section for each published package. */
export function releaseNotes(packages, version, changelogOf) {
  const sections = packages.map((entry) => {
    const text = changelogSection(changelogOf(entry) ?? '', version);
    return `## ${entry.name}\n\n${text || 'No changes of its own; released in step with the others.'}`;
  });
  return `${sections.join('\n\n')}\n`;
}

/** What goes out, in the order in which each package finds what it depends on. */
export function releasePlan(packed) {
  const published = packed.filter((entry) => !entry.private);
  const version = published[0].version;
  return { version, tag: distTag(version), tarballs: published.map((entry) => basename(entry.file)) };
}

/** An environment that does not exist, or has no reviewer, lets a job run without anybody's approval. */
export function needsApproval(environment) {
  return (environment?.protection_rules ?? []).some(
    (rule) => rule.type === 'required_reviewers' && rule.reviewers?.length > 0,
  );
}

function fail(problems) {
  console.error(problems.map((problem) => `release: ${problem}`).join('\n'));
  process.exit(1);
}

if (import.meta.filename === process.argv[1]) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'check' && args[0] === '--confirm') {
    const problems = releaseProblems({ confirm: args[1], packages: readPackages(), changesets: pendingChangesets() });
    if (problems.length > 0) fail(problems);
    console.log('release: ready.');
  } else if (command === 'plan') {
    const packed = packAll();
    const plan = releasePlan(packed);
    const published = packed.filter((entry) => !entry.private);
    const changelog = ({ pkg }) => {
      const path = join(root, 'packages', pkg, 'CHANGELOG.md');
      return existsSync(path) ? readFileSync(path, 'utf8') : '';
    };
    mkdirSync(RELEASE, { recursive: true });
    writeFileSync(join(RELEASE, 'plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
    writeFileSync(join(RELEASE, 'notes.md'), releaseNotes(published, plan.version, changelog));
    console.log(`release: ${plan.version} (${plan.tag}): ${plan.tarballs.join(', ')}`);
  } else if (command === 'approval' && args[0]) {
    if (!needsApproval(json(args[0]))) fail(['the environment has no required reviewer: see RELEASING.md']);
    console.log('release: the environment needs an approval.');
  } else {
    fail(['usage: release.mjs check --confirm "publish <version>" | plan | approval <environment.json>']);
  }
}
