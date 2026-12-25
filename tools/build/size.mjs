// Minified and gzipped size of every entry point, without its peer packages, against a budget.
// The budgets are ceilings for the integrator to ratchet down once the library has code in it.
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { bundle, bundleOfApplication } from './bundle.mjs';
import { entryPoints } from './packages.mjs';
import { root } from './run.mjs';

const budgets = JSON.parse(readFileSync(join(root, 'tools/build/size-budgets.json'), 'utf8'));
let failed = false;

function check(id, { now: text, later }) {
  const bytes = gzipSync(text).length;
  // Texts that exist only behind `ngDevMode`. `[Wireloom]` starts everything `FlowDiagnostics` prints.
  if (text.includes('[Wireloom]')) {
    console.error(`size: ${id} ships development code.`);
    failed = true;
  }
  if (text.includes('ngDeclare')) {
    console.error(`size: ${id} was not linked, so its size is not the one of an application.`);
    failed = true;
  }
  const budget = budgets[id];
  const over = budget === undefined || bytes > budget;
  failed ||= over;
  console.log(
    `size: ${id.padEnd(28)} ${String(bytes).padStart(7)} B of ${budget ?? 'NO BUDGET'}${over ? '  <-- over' : ''}`,
  );
  // What loads on demand has a budget of its own, so that nothing hides behind an `import()`.
  if (later) check(`${id}-on-demand`, { now: later });
}

for (const entry of entryPoints()) {
  check(entry.id, await bundle({ entryPoints: [entry.module] }));

  // Additional components must cost nothing unless imported.
  if (entry.id === 'core' && /['"]@wireloom\/core\//.test(readFileSync(entry.module, 'utf8'))) {
    console.error('size: the primary entry of @wireloom/core imports a secondary entry point.');
    failed = true;
  }

  // Neither may the schemas and the validator of the agent tools: everything but them, as an application
  // that uses no tool would bundle it. It has a budget of its own, so the tools cannot leak into the rest.
  if (entry.id === 'kernel') {
    const namesOf = async (module) => Object.keys(await import(pathToFileURL(module)));
    const tools = new Set(await namesOf(join(root, 'dist/kernel/lib/tools/index.js')));
    const others = (await namesOf(entry.module)).filter((name) => !tools.has(name));
    const contents = `export { ${others.join(', ')} } from ${JSON.stringify(entry.module)};`;
    check('kernel-without-tools', await bundle({ stdin: { contents, resolveDir: root } }));
  }
}

/** Fails when an application has code of another entry point than these. */
function checkOrigin(id, { files }, allowed) {
  const own = new Set(entryPoints().flatMap((entry) => (allowed.includes(entry.id) ? [entry.module] : [])));
  // What an entry point imports from its own package, such as the files of the kernel, belongs to it.
  const isAllowed = (path) =>
    own.has(path) || (allowed.includes('kernel') && path.startsWith(join(root, 'dist/kernel/')));
  const others = files
    .map((path) => join(root, path))
    .filter((path) => path.startsWith(join(root, 'dist')) && !isAllowed(path));
  if (others.length === 0) return;
  console.error(`size: ${id} has code nobody asked for: ${others.map((path) => relative(root, path)).join(', ')}`);
  failed = true;
}

// What an application pays that uses `<wire-loom>` and nothing else: the kit with the layers below it, without
// what no import reaches. In the browser, so without the code of the server.
const flow = "export { Wireloom } from '@wireloom/core';";
const application = await bundleOfApplication(flow);
check('application', application);
checkOrigin('application', application, ['kernel', 'primitives', 'core']);

// Every other component and extension is imported here, and none is used: not a byte may be added. The length is
// compared and not the text, because the minifier may hand out the same short names in another order.
const unused = entryPoints()
  .filter(({ id }) => !['kernel', 'primitives', 'core'].includes(id))
  .map(({ id, pkg }, index) => {
    const name = id === pkg ? pkg : `${pkg}/${id.slice(pkg.length + 1)}`;
    return `import * as unused${index} from '@wireloom/${name}';`;
  });
const withUnused = await bundleOfApplication([...unused, flow].join('\n'));
if (withUnused.now.length !== application.now.length) {
  console.error('size: an application grows with an import from @wireloom that it does not use.');
  failed = true;
}

// An editor of one's own with the headless directives, without the kit.
const headless = await bundleOfApplication(
  `export { FlowProvider, WlEdgeLayer, WlEdgeView, WlFlow, WlHandle, WlNodeView, WlViewport } from '@wireloom/primitives';`,
);
check('application-headless', headless);
checkOrigin('application-headless', headless, ['kernel', 'primitives']);
if (failed) process.exit(1);
