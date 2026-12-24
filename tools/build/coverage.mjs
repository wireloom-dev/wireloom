// Merges the jsdom and browser coverage of the Angular packages and holds each directory to the
// floor of docs/standards/testing.md. The kernel floor is in vitest.kernel.config.mjs.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import coverage from 'istanbul-lib-coverage';
import { EXTENSIONS } from './extensions.mjs';
import { root } from './run.mjs';

/** One entry point of an extension package. `packages/layout/src` is the one without a name. */
const EXTENSION = new RegExp(`^(packages/(?:${EXTENSIONS.join('|')})/[^/]+)/`);
const STRICT = /^packages\/primitives\/src\/lib\/(scope|state|input|keyboard|clock|measure|spatial)\//;

/** The floor in percent for a file, and the directory it is measured in. */
export function floorFor(file) {
  const extension = EXTENSION.exec(file)?.[1];
  if (extension) return { directory: extension, floor: 90 };
  const directory = /^(packages\/(?:primitives|core)\/src\/lib\/[^/]+|packages\/(?:primitives|core)\/[^/]+)\//.exec(
    file,
  )?.[1];
  if (!directory) return null;
  if (STRICT.test(file)) return { directory, floor: 95 };
  return { directory, floor: file.startsWith('packages/core/') ? 85 : 90 };
}

/**
 * Gives the branches of `next` the positions they have in `map`. The jsdom and the browser build put
 * the same branch a column apart, and a merge by position would count it twice, once as never taken.
 * Branches are paired in order among those of one type, line and number of paths; a branch without
 * a partner keeps its position and counts on its own.
 */
export function alignBranches(map, next) {
  for (const [path, file] of Object.entries(next)) {
    if (!map.files().includes(path)) continue;
    const key = ({ type, loc, locations }) => `${type}:${loc.start.line}:${locations.length}`;
    const known = new Map();
    for (const branch of Object.values(map.fileCoverageFor(path).branchMap)) {
      known.set(key(branch), [...(known.get(key(branch)) ?? []), branch]);
    }
    const counts = new Map();
    const taken = {};
    for (const branch of Object.values(file.branchMap)) {
      counts.set(key(branch), (counts.get(key(branch)) ?? 0) + 1);
    }
    for (const [id, branch] of Object.entries(file.branchMap)) {
      const partners = known.get(key(branch));
      // Different numbers on one line: there is no telling which is which.
      if (partners?.length !== counts.get(key(branch))) continue;
      file.branchMap[id] = partners[(taken[key(branch)] = (taken[key(branch)] ?? -1) + 1)];
    }
  }
  return next;
}

export function checkCoverage(reports) {
  const map = coverage.createCoverageMap({});
  for (const report of reports) map.merge(alignBranches(map, JSON.parse(readFileSync(report, 'utf8'))));

  const directories = new Map();
  for (const path of map.files()) {
    const rule = floorFor(relative(root, path).replace(/\\/g, '/'));
    if (!rule) continue;
    const entry = directories.get(rule.directory) ?? { floor: rule.floor, summary: coverage.createCoverageSummary() };
    entry.summary.merge(map.fileCoverageFor(path).toSummary());
    directories.set(rule.directory, entry);
  }

  let failed = false;
  for (const [directory, { floor, summary }] of [...directories].sort()) {
    for (const kind of ['lines', 'branches']) {
      const { pct, total } = summary[kind];
      if (total > 0 && pct < floor) {
        console.error(`coverage: ${directory} ${kind} ${pct}% is below ${floor}%.`);
        failed = true;
      }
    }
  }
  if (failed) process.exit(1);
  console.log(`coverage: ${directories.size} director(ies) at or above their floor.`);
}
