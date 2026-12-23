// Every gate. CI runs exactly this, so a green run here is a green run there.
// Stages run in order; the steps of one stage do not depend on each other and run at the same time.
// A step prints its output only when it fails; `--verbose` prints all of it.
import { execFileSync, spawn } from 'node:child_process';
import { root } from './run.mjs';

const branch =
  process.env.GITHUB_HEAD_REF ||
  execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const workPackage = /^wp\/(\d{3})-/.exec(branch)?.[1];
const verbose = process.argv.includes('--verbose');

const stages = [
  [
    ['toolchain', 'pnpm run toolchain'],
    ['generate', 'pnpm run examples:generate'],
  ],
  [
    ['plan: validate', 'pnpm run plan:validate'],
    ['plan: generated files', 'pnpm run plan:render --check'],
    ['plan: tooling tests', 'pnpm run plan:test'],
    ['upstream: vendored files', 'pnpm run check:vendored'],
    ['upstream: parity matrix', 'pnpm run check:parity'],
    ['upstream: tooling tests', 'pnpm run test:upstream'],
    ['ownership', workPackage ? `pnpm run plan:ownership WP-${workPackage}` : null],
    ['format', 'pnpm run format:check'],
    ['lint', 'pnpm run lint'],
    ['lint fixtures', 'pnpm run lint:fixtures'],
    ['styles lint', 'pnpm run lint:styles'],
    ['type check', 'pnpm run typecheck'],
    ['build', 'pnpm run build'],
  ],
  [
    ['kernel vocabulary', 'node tools/build/check-kernel.mjs'],
    ['tests and coverage', 'pnpm run test'],
    ['styles', 'pnpm run test:styles'],
    ['API goldens', 'pnpm run api:check'],
    ['size budget', 'pnpm run size'],
    ['no upstream code', 'pnpm run check:upstream'],
  ],
  [['end to end', 'pnpm run e2e']],
];

const seconds = (from) => ((Date.now() - from) / 1000).toFixed(1);

/** Runs one step and resolves to whether it passed. */
function step([name, command]) {
  if (!command) {
    console.log(`== ${name}: skipped (branch "${branch}" is not a work package branch)`);
    return true;
  }
  const from = Date.now();
  return new Promise((done) => {
    const child = spawn(command, { cwd: root, shell: true, env: { ...process.env, NG_CLI_ANALYTICS: 'false' } });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('error', (error) => output.push(Buffer.from(String(error))));
    child.on('close', (code) => {
      const passed = code === 0;
      if (!passed || verbose) console.log(`\n== ${name}: output\n${Buffer.concat(output).toString('utf8')}`);
      console.log(`== ${name}: ${passed ? 'ok' : `FAILED (${command})`} (${seconds(from)}s)`);
      done(passed);
    });
  });
}

const started = Date.now();
for (const stage of stages) {
  const passed = await Promise.all(stage.map(step));
  const failed = stage.filter((_, index) => !passed[index]).map(([name]) => name);
  if (failed.length > 0) {
    console.error(`\nverify: failed: ${failed.join(', ')}. Later stages did not run.`);
    process.exit(1);
  }
}
console.log(`\nverify: every gate passed in ${seconds(started)}s.`);
