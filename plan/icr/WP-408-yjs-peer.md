# WP-408: `yjs` is a required peer, and two gates know only optional ones

Status: done
Requested by: agent-408 on 2026-12-24
Blocks: the gates "lint" and "size", and with them `pnpm verify`

## Need

`packages/collab/package.json` names `yjs` as a peer that is not optional. The rule `wl/layers` reports every import of such a library in an extension: `"yjs" has to be an optional peer of @wireloom/collab, or every application installs it`. Every file of the package that uses Yjs fails.

`tools/build/size.mjs` leaves out only optional peers, for the same reason. So it counts Yjs as code of the package and says 28,657 B of 10,000. A copy of the script that leaves `yjs` out says **9,553 B**.

I have not changed it myself, because dependencies are not mine to change, and a comment that switches the rule off would hide the question.

## Smallest change that would work

In `packages/collab/package.json`, as `@wireloom/layout` has it for its libraries:

```diff
   "peerDependenciesMeta": {
     "@wireloom/core": {
       "optional": true
+    },
+    "yjs": {
+      "optional": true
     }
   },
```

## Alternatives considered

Letting the rule and the size script accept a required peer in a package with one entry point. It would be more exact: whoever installs `@wireloom/collab` always needs `yjs`, and with an optional peer the package manager does not say that it is missing. The build of the application does. The guide says it too.

## Meanwhile

The code is as it would be with either change. Every other lint rule passes, and every other budget is kept.

## Outcome

Accepted and applied: `yjs` is an optional peer, as the libraries of `@wireloom/layout` are. The guide says that it is needed, and the build of an application without it fails with its name.

Changed 2026-12-26, before 1.0.0: `yjs` is a required peer, as this request first had it. The rule and the size script now know a library that a package with one entry point needs, and the rule also reports one that is optional there. See [WP-322-early-clicks.md](../reports/WP-322-early-clicks.md).
