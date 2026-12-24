// Every unit and component test with coverage, then the per-directory coverage floor.
//   node tools/build/test.mjs             everything, one after the other
//   node tools/build/test.mjs <part>      `primitives`, `rest` or `extensions`: they share no file, so they can run at the same time
//   node tools/build/test.mjs coverage    the floor, after the other parts
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { bin, root, run } from './run.mjs';
import { checkCoverage } from './coverage.mjs';

const directory = join(root, 'coverage');
const report = (project, target) => join(directory, `${project}-${target}.json`);
const targets = { jsdom: (project) => `ng test ${project}`, browser: (project) => `ng run ${project}:test-browser` };

function testProject(project) {
  for (const target of Object.keys(targets)) rmSync(report(project, target), { force: true });
  rmSync(join(directory, project), { recursive: true, force: true });
  for (const [target, command] of Object.entries(targets)) {
    run(bin(command(project)));
    const written = join(directory, project, 'coverage-final.json');
    cpSync(written, report(project, target));
    rmSync(written);
  }
}

const parts = {
  primitives: () => testProject('primitives'),
  rest() {
    run('pnpm run test:kernel');
    run('pnpm run examples:generate');
    testProject('core');
    // Against the built packages, as an application. Examples are not measured.
    run(bin('ng test examples'));
  },
  extensions: () => testProject('extensions'),
  coverage() {
    const reports = ['primitives', 'core', 'extensions'].flatMap((project) =>
      Object.keys(targets).map((target) => report(project, target)),
    );
    const missing = reports.filter((file) => !existsSync(file));
    if (missing.length > 0) {
      console.error(`coverage: no report ${missing.join(', ')}. Run the tests first.`);
      process.exit(1);
    }
    checkCoverage(reports);
  },
};

const chosen = process.argv.slice(2);
if (chosen.some((name) => !Object.hasOwn(parts, name))) {
  console.error(`test: the parts are ${Object.keys(parts).join(', ')}.`);
  process.exit(1);
}
if (chosen.length === 0) rmSync(directory, { recursive: true, force: true });
for (const name of chosen.length > 0 ? chosen : Object.keys(parts)) parts[name]();
