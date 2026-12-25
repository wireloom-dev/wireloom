# WP-422: the hydration suite knows that WebGL replaces the SVG of its edges

Status: done
Requested by: agent-422 on 2026-12-25
Blocks: "webgl-edges" in `e2e/ssr/examples.spec.ts`

## Need

The same as `WP-421-ssr-known-findings.md` for the example page of WP-422: the server sends 200 edges as SVG, and after the hydration the layer draws them and their SVG goes, as ADR-0023 asks for. No node is replaced. That there is no moment without edges is tested in `packages/renderers/webgl/webgl.browser.spec.ts`, "sends SVG, and WebGL takes over after the hydration without a gap".

## Smallest change that would work

In `KNOWN` of `e2e/ssr/known-findings.ts`, below the pages of the canvas. The suite names three elements for each edge of this page, which have no label:

```ts
  'examples/webgl-edges': [
    'replaced: svg',
    ...Array.from({ length: 200 }, (_, id) =>
      ['g wl-edge', 'path angular-flow__edge-interaction', 'path angular-flow__edge-path'].map(
        (part) => `replaced: ${String(id)}: ${part}`,
      ),
    ).flat(),
  ],
```

The page also needs `WP-422-e2e-driver-messages.md`.

## Alternatives considered

Fewer edges on the page: 200 is the smallest number the page offers, and the list would still be needed.

## Meanwhile

I ran the suite with both changes in the working tree. They are not committed.

## Outcome

Applied as proposed.
