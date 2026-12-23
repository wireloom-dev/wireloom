// Every gate, in order. CI runs exactly this, so a green run here is a green run there.
import { execFileSync } from 'node:child_process';
import { root, run } from './run.mjs';

const branch =
  process.env.GITHUB_HEAD_REF ||
  execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const workPackage = /^wp\/(\d{3})-/.exec(branch)?.[1];

const steps = [
  ['toolchain', 'pnpm run toolchain'],
  ['plan: validate', 'pnpm run plan:validate'],
  ['plan: generated files', 'pnpm run plan:render --check'],
  ['plan: tooling tests', 'pnpm run plan:test'],
  ['ownership', workPackage ? `pnpm run plan:ownership WP-${workPackage}` : null],
  ['format', 'pnpm run format:check'],
  ['generate', 'pnpm run examples:generate'],
  ['lint', 'pnpm run lint'],
  ['lint fixtures', 'pnpm run lint:fixtures'],
  ['type check', 'pnpm run typecheck'],
  ['build', 'pnpm run build'],
  ['kernel vocabulary', 'node tools/build/check-kernel.mjs'],
  ['tests and coverage', 'pnpm run test'],
  ['API goldens', 'pnpm run api:check'],
  ['size budget', 'pnpm run size'],
  ['no upstream code', 'pnpm run check:upstream'],
  ['end to end', 'pnpm run e2e'],
];

const started = Date.now();
for (const [name, command] of steps) {
  if (!command) {
    console.log(`\n== ${name}: skipped (branch "${branch}" is not a work package branch)`);
    continue;
  }
  const from = Date.now();
  console.log(`\n== ${name}`);
  run(command, { NG_CLI_ANALYTICS: 'false' });
  console.log(`== ${name}: ok (${((Date.now() - from) / 1000).toFixed(1)}s)`);
}
console.log(`\nverify: every gate passed in ${((Date.now() - started) / 1000).toFixed(0)}s.`);
