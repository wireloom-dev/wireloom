// Every gate. CI runs exactly this, so a green run here is a green run there.
// Stages run in order; the steps of one stage do not depend on each other and run at the same time.
// Steps marked HEAVY share two slots with every other worktree on the machine (slots.mjs).
// A step prints its output only when it fails; `--verbose` prints all of it.
import { execFileSync, spawn } from 'node:child_process';
import { root } from './run.mjs';
import { withSlot } from './slots.mjs';

const branch =
  process.env.GITHUB_HEAD_REF ||
  execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const workPackage = /^wp\/(\d{3})-/.exec(branch)?.[1];
const verbose = process.argv.includes('--verbose');

/** An application build or a browser run. */
const HEAVY = true;

const stages = [
  [
    ['toolchain', 'pnpm run toolchain'],
    ['generate', 'pnpm run examples:generate'],
  ],
  [
    ['plan: validate', 'pnpm run plan:validate'],
    ['plan: generated files', 'pnpm run plan:render --check'],
    ['plan: tooling tests', 'pnpm run plan:test'],
    ['build: tooling tests', 'node --test tools/build/slots.test.mjs tools/build/coverage.test.mjs'],
    ['release: tooling tests', 'pnpm run test:release'],
    ['upstream: vendored files', 'pnpm run check:vendored'],
    ['upstream: parity matrix', 'pnpm run check:parity'],
    ['upstream: tooling tests', 'pnpm run test:upstream'],
    ['ownership', workPackage ? `pnpm run plan:ownership WP-${workPackage}` : null],
    ['format', 'pnpm run format:check'],
    ['lint', 'pnpm run lint'],
    ['lint fixtures', 'pnpm run lint:fixtures'],
    ['styles lint', 'pnpm run lint:styles'],
    ['type check', 'pnpm run typecheck'],
    ['build', 'pnpm run build', HEAVY],
  ],
  [
    ['kernel vocabulary', 'node tools/build/check-kernel.mjs'],
    ['contracts', 'node tools/build/check-contracts.mjs'],
    ['docs: tests', 'node --test apps/docs/tools/content.test.mjs'],
    ['tests: primitives', 'node tools/build/test.mjs primitives', HEAVY],
    ['tests: kernel, kit and examples', 'node tools/build/test.mjs rest', HEAVY],
    ['tests: extensions', 'node tools/build/test.mjs extensions', HEAVY],
    // Runs what is in dist, which nothing in this stage writes.
    ['end to end', 'pnpm run e2e', HEAVY],
    ['schematics', 'node --test "packages/schematics/test/*.test.mjs"', HEAVY],
    ['styles', 'pnpm run test:styles'],
    ['API goldens', 'pnpm run api:check'],
    ['size budget', 'pnpm run size'],
    ['no upstream code', 'pnpm run check:upstream'],
    ['tarballs', 'pnpm run check:tarballs'],
  ],
  [['coverage', 'node tools/build/test.mjs coverage']],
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
  const passed = await Promise.all(
    stage.map((entry) => (entry[2] === HEAVY ? withSlot(() => step(entry)) : step(entry))),
  );
  const failed = stage.filter((_, index) => !passed[index]).map(([name]) => name);
  if (failed.length > 0) {
    console.error(`\nverify: failed: ${failed.join(', ')}. Later stages did not run.`);
    // Not `process.exit`: where the output is a pipe, as in CI, it would cut off what is not written yet.
    process.exitCode = 1;
    break;
  }
}
if (!process.exitCode) console.log(`\nverify: every gate passed in ${seconds(started)}s.`);
