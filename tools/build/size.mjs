// Minified and gzipped size of every entry point, without its peer packages, against a budget.
// The budgets are ceilings for the integrator to ratchet down once the library has code in it.
//
// The packages are published in the partial format of Angular. An application never ships that: its build links
// it, which replaces the declarations and drops the class metadata. So the linked code is what is measured.
import { ConsoleLogger, LogLevel, NodeJSFileSystem } from '@angular/compiler-cli';
import { createEs2015LinkerPlugin } from '@angular/compiler-cli/linker/babel';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { EXTENSIONS, readExtension } from './extensions.mjs';
import { entryPoints } from './packages.mjs';
import { root } from './run.mjs';

const budgets = JSON.parse(readFileSync(join(root, 'tools/build/size-budgets.json'), 'utf8'));
let failed = false;

// The copy the linker is made for: a dependency of the compiler, not of this repository.
const requireOfCompiler = createRequire(createRequire(import.meta.url).resolve('@angular/compiler-cli/package.json'));
const { transformAsync } = await import(pathToFileURL(requireOfCompiler.resolve('@babel/core')));
const linker = createEs2015LinkerPlugin({
  fileSystem: new NodeJSFileSystem(),
  logger: new ConsoleLogger(LogLevel.error),
  linkerJitMode: false,
});
const link = {
  name: 'angular-linker',
  setup({ onLoad }) {
    onLoad({ filter: /\.m?js$/ }, async ({ path }) => {
      const code = readFileSync(path, 'utf8');
      if (!code.includes('ngDeclare')) return { contents: code };
      const options = { filename: path, plugins: [linker], configFile: false, babelrc: false, compact: false };
      return { contents: (await transformAsync(code, options)).code };
    });
  },
};

// The packages of the library as they were built, for the bundle of an application.
const library = {
  name: 'library',
  setup({ onResolve }) {
    const modules = new Map(entryPoints().map(({ id, module }) => [id, module]));
    onResolve({ filter: /^@wireloom\// }, ({ path }) => ({
      path: modules.get(path.slice('@wireloom/'.length).replaceAll('/', '-')),
      sideEffects: false,
    }));
  },
};
const peers = ['@angular/*', 'rxjs', 'rxjs/*', 'tslib'];
/** The libraries an application installs for an extension, such as dagre. */
const libraries = EXTENSIONS.flatMap((name) => [...readExtension(root, name).optional]);

/** The code of an entry point: what is loaded with it, and what an `import()` in it loads later. */
async function bundle(input) {
  const { outputFiles, metafile } = await build({
    splitting: true,
    metafile: true,
    entryNames: 'entry',
    absWorkingDir: root,
    outdir: root,
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    logLevel: 'error',
    // What the Angular CLI sets in a production build. Code behind it must cost nothing.
    define: { ngDevMode: 'false', ngJitMode: 'false' },
    plugins: [link],
    external: ['@wireloom/*', ...peers, ...libraries],
    ...input,
  });
  const loaded = new Set(['entry.js']);
  // A set yields what is added to it during the loop.
  for (const file of loaded) {
    for (const { kind, path, external } of metafile.outputs[file].imports) {
      if (kind === 'import-statement' && !external) loaded.add(path);
    }
  }
  const textOf = (files) => files.map(({ text }) => text).join('\n');
  const isLoaded = ({ path }) => loaded.has(basename(path));
  return { now: textOf(outputFiles.filter(isLoaded)), later: textOf(outputFiles.filter((file) => !isLoaded(file))) };
}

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

// What an application pays that uses `<wire-loom>` and nothing else: the kit with the layers below it, without
// what no import reaches. In the browser, so without the code of the server.
check(
  'application',
  await bundle({
    stdin: { contents: "export { Wireloom } from '@wireloom/core';", resolveDir: root },
    define: { ngDevMode: 'false', ngJitMode: 'false', ngServerMode: 'false' },
    plugins: [library, link],
    external: peers,
  }),
);
if (failed) process.exit(1);
