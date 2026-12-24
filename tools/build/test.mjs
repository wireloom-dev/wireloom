// Every unit and component test with coverage, then the per-directory coverage floor.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { bin, root, run } from './run.mjs';
import { checkCoverage } from './coverage.mjs';

rmSync(join(root, 'coverage'), { recursive: true, force: true });
run('pnpm run test:kernel');
run('pnpm run examples:generate');

const reports = [];
for (const project of ['primitives', 'core']) {
  for (const [target, command] of [
    ['jsdom', `ng test ${project}`],
    ['browser', `ng run ${project}:test-browser`],
  ]) {
    run(bin(command));
    const written = join(root, 'coverage', project, 'coverage-final.json');
    if (existsSync(written)) {
      const kept = join(root, 'coverage', `${project}-${target}.json`);
      cpSync(written, kept);
      rmSync(written);
      reports.push(kept);
    }
  }
}
// Against the built packages, as an application. Examples are not measured.
run(bin('ng test examples'));
checkCoverage(reports);
