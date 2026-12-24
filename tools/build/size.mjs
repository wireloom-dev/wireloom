// Minified and gzipped size of every entry point, without its peer packages, against a budget.
// The budgets are ceilings for the integrator to ratchet down once the library has code in it.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { entryPoints } from './packages.mjs';
import { root } from './run.mjs';

const budgets = JSON.parse(readFileSync(join(root, 'tools/build/size-budgets.json'), 'utf8'));
let failed = false;
for (const entry of entryPoints()) {
  const result = await build({
    entryPoints: [entry.module],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    logLevel: 'error',
    // What the Angular CLI sets in a production build. Code behind it must cost nothing.
    define: { ngDevMode: 'false' },
    external: ['@angular/*', '@wireloom/*', 'rxjs', 'rxjs/*', 'tslib'],
  });
  const bytes = gzipSync(result.outputFiles[0].contents).length;
  // Texts that exist only behind `ngDevMode`. `[Wireloom]` starts everything `FlowDiagnostics` prints.
  if (result.outputFiles[0].text.includes('[Wireloom]')) {
    console.error(`size: ${entry.id} ships development code.`);
    failed = true;
  }
  const budget = budgets[entry.id];
  const over = budget === undefined || bytes > budget;
  failed ||= over;
  console.log(
    `size: ${entry.id.padEnd(28)} ${String(bytes).padStart(7)} B of ${budget ?? 'NO BUDGET'}${over ? '  <-- over' : ''}`,
  );

  // Additional components must cost nothing unless imported.
  if (entry.id === 'core' && /['"]@wireloom\/core\//.test(readFileSync(entry.module, 'utf8'))) {
    console.error('size: the primary entry of @wireloom/core imports a secondary entry point.');
    failed = true;
  }
}
if (failed) process.exit(1);
