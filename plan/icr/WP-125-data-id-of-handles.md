# WP-125: a spec of the nodes takes handles for nodes, since handles have a data-id

Status: done
Requested by: agent-125 on 2026-12-23
Blocks: `pnpm verify` (browser specs of the kit)

## Need

US-125-02 asks for `data-id` on a handle with the value of upstream, `<flow>-<node>-<handle>-<type>`. `nodes.browser.spec.ts` (WP-110) collects every `[data-id]` and expects nodes only, so "are rendered only in view, once they are measured, with onlyRenderVisibleElements" fails with `near, 1-near-null-target, 1-near-null-source`. What it is about, which nodes are rendered, still holds.

## Smallest change that would work

`packages/core/src/lib/nodes/nodes.browser.spec.ts`:

```diff
-    const rendered = () => Array.from(document.querySelectorAll('[data-id]'), (node) => node.getAttribute('data-id'));
+    const nodes = '.angular-flow__node[data-id]';
+    const rendered = () => Array.from(document.querySelectorAll(nodes), (node) => node.getAttribute('data-id'));
```

ADR-0022 says "handles must not carry it" about `data-id`. Upstream handles do carry it; the values only have to differ from the ids of nodes and edges, and they do. "(the value on a handle must differ from both)" would be right.

Tried with the selector `.angular-flow__node` and reverted: all 22 browser specs of the kit pass.

## Alternatives considered

- No `data-id` on handles: not what the story and upstream say.

## Meanwhile

The one spec fails on this branch. Nothing else waits.

## Outcome

Accepted 2026-12-23, as proposed, with the words of ADR-0022.

Done, checked in the review of WP-310: see `packages/core/src/lib/nodes/nodes.browser.spec.ts`.
