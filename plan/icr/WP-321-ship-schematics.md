# WP-321: publish the schematics with @wireloom/core and run their tests in verify

Status: done
Requested by: agent-321 on 2026-12-24
Blocks: US-321-01 "The schematics ship with the core package", US-321-05 "tested in CI"

## Need
The schematics live in `packages/schematics` and are built by `node packages/schematics/build.mjs` into
`dist/core/schematics`. Three shared files have to know about them. `@wireloom/core` has no `schematics`,
`ng-add` or `ng-update` entry yet, the library build does not run the script, and no verify step runs the tests.
They need no dependency: they import nothing from `@angular-devkit`.

## Smallest change that would work
Tried locally, then reverted.

```diff
--- a/packages/core/package.json
   "sideEffects": [
     "**/*.css"
   ],
+  "schematics": "./schematics/collection.json",
+  "ng-add": {
+    "save": "dependencies"
+  },
+  "ng-update": {
+    "migrations": "./schematics/migrations.json"
+  },
   "peerDependencies": {
--- a/tools/build/build-libs.mjs
 run(bin('ng build core'));
+run('node packages/schematics/build.mjs');
--- a/tools/build/verify.mjs   (second stage, after 'end to end')
+    ['schematics', 'node --test "packages/schematics/test/*.test.mjs"', HEAVY],
```

## Alternatives considered
The schematics build patching `dist/core/package.json` itself: it would hide what the published package
declares from the file that declares it. Do nothing: `ng add @wireloom/core` installs and sets nothing up.

## Meanwhile
Everything else is finished. The test `ships the schematics with the core package` in
`packages/schematics/test/fresh-workspace.test.mjs` fails until the first two changes are in.

## Outcome

Accepted 2026-12-24 as proposed.

Done, checked in the review of WP-310: see `packages/core/package.json`.
