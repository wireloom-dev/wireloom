# WP-414: the hydration suite knows that a custom element starts in the browser

Status: done
Requested by: agent-414 on 2026-12-24
Blocks: `e2e/ssr/examples.spec.ts` for `elements-plain-host`

## Need
`e2e/ssr/examples.spec.ts` compares the number of nodes the server sends with the number after the hydration. The example `elements-plain-host` shows a host without Angular. A custom element does nothing on a server, as the brief asks, so the server sends an empty frame and the three nodes come in the browser. Nothing is replaced and nothing is printed; this count is the only finding.

`KNOWN` is the place for a finding that is intended. The path is not mine, and it is a gate, so I have not entered it.

## Smallest change that would work
```diff
--- a/e2e/ssr/known-findings.ts
+++ b/e2e/ssr/known-findings.ts
@@ export const KNOWN
   'examples/agent-two-flows': [NO_WEBMCP],
 
+  // A custom element does nothing on the server and starts in the browser (US-414-03).
+  'examples/elements-plain-host': ['0 nodes from the server, 3 now'],
+
   // A canvas takes over the edges after the hydration, and their SVG goes (ADR-0023). Nodes stay what they were.
```

## Alternatives considered
No example page: `e2e/examples` would lose the axe scan and the documentation its live example.

## Meanwhile
That one test fails on the branch.

## Outcome

Accepted and applied: nothing on the server is what the story asks for.
