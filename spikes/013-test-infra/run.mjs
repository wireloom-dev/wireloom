// The four test layers, one after another, each timed. Run from anywhere:
//   node spikes/013-test-infra/run.mjs
// E2E_BROWSERS=chromium,firefox,webkit selects the browsers of the two Playwright layers.
import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));

const layers = [
  ['type tests', root, 'tsc -p spikes/013-test-infra/tsconfig.json'],
  [
    'component tests (real browser)',
    root,
    'ng test spike --include="013-test-infra/**/*.browser.spec.ts" --browsers=chromium --headless',
  ],
  ['build of the test application', here, 'ng build app'],
  ['upstream spec and hydration', here, 'playwright test -c playwright.config.ts'],
];

const times = [];
for (const [name, cwd, command] of layers) {
  console.log(`\n== ${name}`);
  const from = Date.now();
  const env = { ...process.env, NG_CLI_ANALYTICS: 'false' };
  const { status } = spawnSync(`pnpm exec ${command}`, { cwd, shell: true, stdio: 'inherit', env });
  if (status !== 0) process.exit(status ?? 1);
  times.push([name, (Date.now() - from) / 1000]);
}
console.log('');
for (const [name, seconds] of times) console.log(`${seconds.toFixed(1).padStart(7)}s  ${name}`);
