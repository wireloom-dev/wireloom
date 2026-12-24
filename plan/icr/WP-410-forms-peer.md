# WP-410: `@angular/forms` is an optional peer of the plugins

Status: done
Requested by: agent-410 on 2026-12-24
Blocks: the lint stage of `pnpm verify`, with two findings of `wl/layers` (`undeclared`) in `packages/plugins/forms`

## Need

`@wireloom/plugins/forms` imports `@angular/forms/signals`, and the types of `@angular/forms`. Whoever uses that entry point has to have the package, and nobody else needs it. The rule for the layers says the same and asks for an optional peer.

## Smallest change that would work

`packages/plugins/package.json`, with the range of the other Angular peers:

```diff
   "peerDependencies": {
     "@angular/common": ">=22.2.0 <23.0.0",
     "@angular/core": ">=22.2.0 <23.0.0",
+    "@angular/forms": ">=22.2.0 <23.0.0",
     "@wireloom/core": "0.0.0",
     "@wireloom/kernel": "0.0.0",
     "@wireloom/primitives": "0.0.0"
   },
   "peerDependenciesMeta": {
+    "@angular/forms": {
+      "optional": true
+    },
     "@wireloom/core": {
       "optional": true
     }
   },
```

And `pnpm install --lockfile-only`, which adds the package to `packages/plugins` in `pnpm-lock.yaml`. It is in the workspace already, so nothing is downloaded.

## Alternatives considered

- A peer that is not optional: every application with the history plugin would install the forms.
- A package of its own for the forms: one more package for 1.5 kB.
- Types of our own instead of the import: `injectNodeForm()` calls `form()`, so the import stays.

## Meanwhile

The entry point is built and tested with the `@angular/forms` of the workspace. The lint rule was run on its own against a copy of the manifest with this patch: no finding. The patch itself is not applied, and the lock file was not tried.

## Outcome

Accepted and applied as proposed, with the lock file.
