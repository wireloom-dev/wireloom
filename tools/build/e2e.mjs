// Runs the named end-to-end suites against the built applications (`pnpm build` first).
import { bin, run } from './run.mjs';

for (const name of process.argv.slice(2)) {
  run(bin(`playwright test -c e2e/${name}/playwright.config.ts --pass-with-no-tests`));
}
