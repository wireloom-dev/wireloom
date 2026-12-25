# WP-131: `primitives.css` lets the pointer reach a reconnect anchor

Status: done
Requested by: agent-131 on 2026-12-23
Blocks: US-131-06 for a flow without the kit, unless the application writes the rule

## Need

The `svg` of `wlEdgeLayer` has `pointer-events: none`, which its content inherits; only `path` elements get the pointer back. An anchor on a `circle`, `rect` or `g` with `wlReconnectAnchor` is never hit. The stylesheet of the kit has the rule for its own class, `.angular-flow__edgeupdater`.

## Smallest change that would work

`packages/primitives/styles/primitives.css`, before the rule of `.wl-handle`:

```diff
+  .wl-reconnect-anchor {
+    pointer-events: all;
+  }
+
```

Tried here: `pnpm lint:styles`, the tests of the styles, and `wl-reconnect-anchor.browser.spec.ts` without its own copy of the rule pass. Reverted. When it is there, that copy in the styles of the spec can go.

## Alternatives considered

- A style binding on the host of the directive: an inline style wins over every stylesheet of the application.
- Nothing: every headless application has to find out why its anchor does not react.

## Meanwhile

The browser spec has the rule in its own styles.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `packages/primitives/styles/primitives.css`.
