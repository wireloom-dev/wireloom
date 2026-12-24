# WP-414: `@angular/platform-browser` as a peer of `@wireloom/elements`

Status: done
Requested by: agent-414 on 2026-12-24
Blocks: the `lint` gate of this branch (`"@angular/platform-browser" is not a dependency or a peer of @wireloom/elements`)

## Need

A page without Angular has no application, so the element starts one with `createApplication()`. That function is in `@angular/platform-browser`, and nothing in `@angular/core` or `@angular/common` replaces it. The peer cannot be optional: without it the package does nothing.

## Smallest change that would work

`packages/elements/package.json`, in `peerDependencies`:

```diff
     "@angular/core": ">=22.2.0 <23.0.0",
+    "@angular/platform-browser": ">=22.2.0 <23.0.0",
     "@wireloom/core": "0.0.0",
```

and what `pnpm install` makes of it in `pnpm-lock.yaml` (the version is in the workspace already).

`@wireloom/core` should lose its entry in `peerDependenciesMeta` at the same time: the element is `<wire-loom>`, so the kit is not optional here.

## Alternatives considered

- `@angular/elements`: a peer more, and it needs `createApplication()` as well.
- A function the host passes in that makes the application: asks a team without Angular to write Angular.

## Meanwhile

The package is written against it. It resolves from the root of the workspace, so the build and the tests run. Only the lint rule fails, for one import.

## Outcome

Accepted and done: the integrator added the peer to `packages/elements/package.json` and its entry to the lockfile, in a commit on `wp/414-elements`.
