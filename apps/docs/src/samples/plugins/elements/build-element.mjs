// node build-element.mjs flow-element.js public
// writes public/flow-element.js and public/flow-element.css
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ConsoleLogger, LogLevel, NodeJSFileSystem } from '@angular/compiler-cli';
import { createEs2015LinkerPlugin } from '@angular/compiler-cli/linker/babel';
import { build } from 'esbuild';

// The Babel that the Angular compiler brings along.
const requireHere = createRequire(import.meta.url);
const { transformAsync } = createRequire(requireHere.resolve('@angular/compiler-cli/package.json'))('@babel/core');

const linker = createEs2015LinkerPlugin({
  fileSystem: new NodeJSFileSystem(),
  logger: new ConsoleLogger(LogLevel.warn),
  linkerJitMode: false,
});

/** Angular packages are published half compiled. This does the rest, so that no compiler is needed in the page. */
const angular = {
  name: 'angular',
  setup({ onLoad }) {
    onLoad({ filter: /\.mjs$/ }, async ({ path }) => {
      const code = await readFile(path, 'utf8');
      if (!code.includes('ngDeclare')) return { contents: code };
      const options = { filename: path, plugins: [linker], configFile: false, babelrc: false, compact: false };
      return { contents: (await transformAsync(code, options)).code };
    });
  },
};

/** Bundles a file for the browser. `options` are the ones of esbuild. */
export const bundle = ({ plugins = [], ...options }) =>
  build({
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    define: { ngDevMode: 'false', ngJitMode: 'false', ngServerMode: 'false' },
    plugins: [...plugins, angular],
    ...options,
  });

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , entry, outdir] = process.argv;
  await bundle({ entryPoints: [entry], outdir });
}
