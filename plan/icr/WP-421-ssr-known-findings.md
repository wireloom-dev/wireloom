# WP-421: the hydration suite knows that a canvas replaces the SVG of its edges

Status: done
Requested by: agent-421 on 2026-12-24
Blocks: the gate "end to end" on the branch of WP-421

## Need
`e2e/ssr/examples.spec.ts` runs over every example page and fails for each element of the server that is no longer in the page after the hydration. The two pages of WP-421 fail, because the layer does what ADR-0023 asks for: the server sends SVG, and after the hydration the edges a canvas draws leave it. No node is replaced and nothing is printed. That the change cannot be seen is tested in `packages/renderers/canvas/hybrid.browser.spec.ts`, "sends SVG, and the canvas takes over after the hydration".

`KNOWN` in `e2e/ssr/known-findings.ts` is the place for a finding that is intended, and it fails when the finding is gone. The path is not mine, and it is a gate, so I have not entered them myself.

## Smallest change that would work
```diff
@@ -35,6 +35,18 @@ const NO_WEBMCP =
   'problems: [Wireloom] webmcp-unavailable: WebMCP is not available, so no tool is registered. ' +
   'It needs a browser that has it, and https or localhost.';
 
+/** Every element of an edge with a label. */
+const replacedEdge = (id: string): string[] =>
+  [
+    'circle wl-reconnect-anchor',
+    'g angular-flow__edge-textwrapper',
+    'g wl-edge',
+    'path angular-flow__edge-interaction',
+    'path angular-flow__edge-path',
+    'rect angular-flow__edge-textbg',
+    'text angular-flow__edge-text',
+  ].map((part) => `replaced: ${id}: ${part}`);
+
 export const KNOWN: Readonly<Record<string, readonly string[]>> = {
   // The pages themselves: one adds a node once it is ready, one shows that an edge without its nodes is reported.
   'examples/nesting': ['9 nodes from the server, 10 now'],
@@ -44,6 +56,10 @@ export const KNOWN: Readonly<Record<string, readonly string[]>> = {
   'examples/agent-tools': [NO_WEBMCP],
   'examples/agent-two-flows': [NO_WEBMCP],
 
+  // A canvas takes over the edges after the hydration, and their SVG goes (ADR-0023). Nodes stay what they were.
+  'examples/canvas-edges': ['replaced: svg', ...['1', '2', '3', '4'].flatMap(replacedEdge)],
+  'examples/canvas-level-of-detail': ['replaced: svg'],
+
   // Not supported (ADR-0020), and worse than the ADR says when the portal has projected content. For WP-311.
   'deferred part of a node': ['its toolbar goes away', 'it does not hydrate'],
 
```

## Alternatives considered
- Example pages without server rendering: it would hide what the gate should see.
- `findingsOf` leaves out edges of a flow with a canvas: then an edge that is replaced by mistake would pass.

## Meanwhile
The two tests fail on the branch. With the change in the working tree they pass; it is not committed.

## Outcome

Accepted and applied as proposed. It is what ADR-0023 asks for, the list names each element, and the suite fails when one more goes or one of these stays.
