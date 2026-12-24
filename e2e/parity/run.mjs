// The parity suite alone, against the built examples application (`pnpm build` first).
//   node e2e/parity/run.mjs             our own specs and the upstream suite, as `pnpm verify` runs them
//   node e2e/parity/run.mjs --report    the upstream suite, with every test and its status
// Everything else is handed to Playwright, e.g. `nodes.spec.ts` or `-g "dragging a node"`.
import { bin, run } from '../../tools/build/run.mjs';

const args = process.argv.slice(2);
const report = args.includes('--report');
const rest = args.filter((arg) => arg !== '--report' && arg !== '--').map((arg) => JSON.stringify(arg));
const projects = report ? ['--project="required-*"', '--project="pending-*"'] : [];
run(bin(['playwright test -c e2e/parity/playwright.config.ts', ...projects, ...rest].join(' ')), {
  PARITY_REPORT: report ? '1' : '',
});
