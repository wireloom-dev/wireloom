# WP-423: a chunk that loads on demand does not count as loaded at once

Status: done
Requested by: agent-423 on 2026-12-24
Blocks: `pnpm run size`, which fails on the branch without it (`compute 10946 B of 6000`)

## Need

`tools/build/size.mjs` bundles an entry point into one file, so what the package loads with `import()` is counted as if it was loaded at once. For `@wireloom/compute` that is the kernel and its fallback, which load in the worker with the first task. The integrator decided that such a part does not count against the budget and that its size is reported.

With the change below: `compute 1836 B of 6000, and 9102 B on demand`. All other entry points keep the size they have, to the byte (measured with a copy of the script).

## Smallest change that would work

```diff
--- a/tools/build/size.mjs
+++ b/tools/build/size.mjs
@@ -8,7 +8,7 @@
 import { build } from 'esbuild';
 import { readFileSync } from 'node:fs';
 import { createRequire } from 'node:module';
-import { join } from 'node:path';
+import { basename, join } from 'node:path';
 import { pathToFileURL } from 'node:url';
 import { gzipSync } from 'node:zlib';
 import { EXTENSIONS, readExtension } from './extensions.mjs';
@@ -53,8 +53,14 @@
 /** The libraries an application installs for an extension, such as dagre. */
 const libraries = EXTENSIONS.flatMap((name) => [...readExtension(root, name).optional]);
 
+/** The code of an entry point: what is loaded with it, and what an `import()` in it loads later. */
 async function bundle(input) {
-  const result = await build({
+  const { outputFiles, metafile } = await build({
+    splitting: true,
+    metafile: true,
+    entryNames: 'entry',
+    absWorkingDir: root,
+    outdir: root,
     bundle: true,
     minify: true,
     write: false,
@@ -66,11 +72,21 @@
     external: ['@wireloom/*', ...peers, ...libraries],
     ...input,
   });
-  return result.outputFiles[0];
+  const loaded = new Set(['entry.js']);
+  // A set yields what is added to it during the loop.
+  for (const file of loaded) {
+    for (const { kind, path, external } of metafile.outputs[file].imports) {
+      if (kind === 'import-statement' && !external) loaded.add(path);
+    }
+  }
+  const textOf = (files) => files.map(({ text }) => text).join('\n');
+  const isLoaded = ({ path }) => loaded.has(basename(path));
+  return { now: textOf(outputFiles.filter(isLoaded)), later: textOf(outputFiles.filter((file) => !isLoaded(file))) };
 }
 
-function check(id, { contents, text }) {
-  const bytes = gzipSync(contents).length;
+function check(id, { now, later }) {
+  const bytes = gzipSync(now).length;
+  const text = now + later;
   // Texts that exist only behind `ngDevMode`. `[Wireloom]` starts everything `FlowDiagnostics` prints.
   if (text.includes('[Wireloom]')) {
     console.error(`size: ${id} ships development code.`);
@@ -84,7 +100,7 @@
   const over = budget === undefined || bytes > budget;
   failed ||= over;
   console.log(
-    `size: ${id.padEnd(28)} ${String(bytes).padStart(7)} B of ${budget ?? 'NO BUDGET'}${over ? '  <-- over' : ''}`,
+    `size: ${id.padEnd(28)} ${String(bytes).padStart(7)} B of ${budget ?? 'NO BUDGET'}${over ? '  <-- over' : ''}${later && `, and ${gzipSync(later).length} B on demand`}`,
   );
 }
 
```

## Alternatives considered

- A budget of 11,000 B for `compute`. It would hide the size of what an application really loads.
- A second entry point such as `@wireloom/compute/force`, imported with `import()`. It is external for the script, so its size would show in a budget of its own, but it would be public for the sake of a script.

## Meanwhile

`pnpm run size` fails for `compute` on the branch, and for nothing else.

## Outcome

Done, with one addition: what loads on demand has a budget of its own (`compute-on-demand`, 10,000 B), so that nothing can hide behind an `import()`.
