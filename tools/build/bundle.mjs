// Bundles code of the library as the build of an application does: linked, minified, without its peer packages.
// The packages have to be built. `size.mjs` weighs the result, and the benchmark weighs its features.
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
import { EXTENSIONS, readExtension } from './extensions.mjs';
import { entryPoints } from './packages.mjs';
import { root } from './run.mjs';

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

/** Whether a bundler may leave out the code of a package that is imported and not used. */
function mayBeLeftOut(pkg) {
  const { sideEffects } = JSON.parse(readFileSync(join(root, 'dist', pkg, 'package.json'), 'utf8'));
  return sideEffects === false || (Array.isArray(sideEffects) && sideEffects.every((name) => name.endsWith('.css')));
}

// The packages of the library as they were built, for the bundle of an application.
const library = {
  name: 'library',
  setup({ onResolve }) {
    const modules = new Map(
      entryPoints().map(({ id, module, pkg }) => [id, { path: module, sideEffects: !mayBeLeftOut(pkg) }]),
    );
    onResolve({ filter: /^@wireloom\// }, ({ path }) =>
      modules.get(path.slice('@wireloom/'.length).replaceAll('/', '-')),
    );
  },
};
const peers = ['@angular/*', 'rxjs', 'rxjs/*', 'tslib'];
/** What an application installs for an extension, such as dagre or Yjs. */
const libraries = EXTENSIONS.flatMap((name) => {
  const { optional, libraries } = readExtension(root, name);
  return [...optional, ...libraries];
});

/** The code of an entry point: what is loaded with it, and what an `import()` in it loads later. */
export async function bundle(input) {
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
  return {
    now: textOf(outputFiles.filter(isLoaded)),
    later: textOf(outputFiles.filter((file) => !isLoaded(file))),
    // The files with code in the result, by their path from the root of the repository.
    files: Object.values(metafile.outputs).flatMap(({ inputs }) =>
      Object.entries(inputs).flatMap(([path, { bytesInOutput }]) => (bytesInOutput > 0 ? [path] : [])),
    ),
  };
}

/**
 * What a browser loads of an application with these exports and nothing else: the layers below them too, without
 * what no import reaches and without the code of the server.
 *
 * @param contents - for example `export { Wireloom } from '@wireloom/core';`
 */
export const bundleOfApplication = (contents) =>
  bundle({
    stdin: { contents, resolveDir: root },
    define: { ngDevMode: 'false', ngJitMode: 'false', ngServerMode: 'false' },
    plugins: [library, link],
    external: [...peers, ...libraries],
  });
