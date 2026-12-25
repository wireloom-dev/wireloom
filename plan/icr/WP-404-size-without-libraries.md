# WP-404: the size gate leaves the libraries of an extension out, as it says it does

Status: done
Requested by: agent-404 on 2026-12-24
Blocks: the gate `size budget` of `pnpm verify` for `@wireloom/layout/dagre` and `@wireloom/layout/d3-force`

## Need

`tools/build/size.mjs` promises the "size of every entry point, without its peer packages", but its list of externals has only Angular, RxJS and tslib. An optional peer of an extension is bundled into the entry point, so the gate measures dagre and not the adapter:

| Entry point | Now | With the patch | Budget |
|---|---|---|---|
| `layout-dagre` | 17,341 B | 358 B | 4,000 B |
| `layout-d3-force` | 5,946 B | 532 B | 4,000 B |
| `layout-d3-hierarchy` | 3,068 B | 623 B | 4,000 B |
| `layout-elk` | 656 B | 656 B | 4,000 B |
| `layout` | 4,578 B | 4,578 B | 6,000 B |

No other number changes. The published package does not contain these libraries; the application installs them and pays for them once, whoever else uses them.

## Smallest change that would work

```diff
diff --git a/tools/build/size.mjs b/tools/build/size.mjs
index cc6600d..40c83ad 100644
--- a/tools/build/size.mjs
+++ b/tools/build/size.mjs
@@ -11,6 +11,7 @@ import { createRequire } from 'node:module';
 import { join } from 'node:path';
 import { pathToFileURL } from 'node:url';
 import { gzipSync } from 'node:zlib';
+import { EXTENSIONS, readExtension } from './extensions.mjs';
 import { entryPoints } from './packages.mjs';
 import { root } from './run.mjs';
 
@@ -49,6 +50,8 @@ const library = {
   },
 };
 const peers = ['@angular/*', 'rxjs', 'rxjs/*', 'tslib'];
+/** The libraries an application installs for an extension, such as dagre. */
+const libraries = EXTENSIONS.flatMap((name) => [...readExtension(root, name).optional]);
 
 async function bundle(input) {
   const result = await build({
@@ -60,7 +63,7 @@ async function bundle(input) {
     // What the Angular CLI sets in a production build. Code behind it must cost nothing.
     define: { ngDevMode: 'false', ngJitMode: 'false' },
     plugins: [link],
-    external: ['@wireloom/*', ...peers],
+    external: ['@wireloom/*', ...peers, ...libraries],
     ...input,
   });
   return result.outputFiles[0];
```

## Alternatives considered

- Higher budgets, 18,000 B for `layout-dagre` and 6,500 B for `layout-d3-force`: the gate then watches the release notes of dagre, and an adapter could grow by some thousand bytes unseen.
- The application imports the library and hands it over, as it does with ELK: one more line for everybody who uses dagre, to please a gate.
- Do nothing: the gate stays red.

## Meanwhile

Everything else goes on. `pnpm run size` was run once with the patch, for the table, and once without it.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `tools/build/size.mjs`.
