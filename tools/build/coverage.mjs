// Merges the jsdom and browser coverage of the Angular packages and holds each directory to the
// floor of docs/standards/testing.md. The kernel floor is in vitest.kernel.config.mjs.
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import coverage from 'istanbul-lib-coverage';
import { root } from './run.mjs';

const STRICT = /^packages\/primitives\/src\/lib\/(scope|state|input|keyboard|clock|measure|spatial)\//;

/** The floor in percent for a file, and the directory it is measured in. */
export function floorFor(file) {
  const directory = /^(packages\/(?:primitives|core)\/src\/lib\/[^/]+|packages\/(?:primitives|core)\/[^/]+)\//.exec(
    file,
  )?.[1];
  if (!directory) return null;
  if (STRICT.test(file)) return { directory, floor: 95 };
  return { directory, floor: file.startsWith('packages/core/') ? 85 : 90 };
}

export function checkCoverage(reports) {
  const map = coverage.createCoverageMap({});
  for (const report of reports) map.merge(JSON.parse(readFileSync(report, 'utf8')));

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
