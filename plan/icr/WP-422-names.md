# WP-422: names of the WebGL layer, and what the architecture page says about it

Status: done
Requested by: agent-422 on 2026-12-25
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names of `@wireloom/renderers/webgl`, and `docs/architecture/beyond-parity.md` still promises node sprites with it, which are WP-424 now.

## Smallest change that would work

1. `docs/architecture/glossary.md`, a last row in the table of "Renderers":

   ```markdown
   | `provideWebglEdgeLayer()` | Draws the lines and markers of the edges with WebGL2, and everything else as `provideCanvasEdgeLayer()`, with its options. The canvas draws the lines too while there is no WebGL2. |
   ```

2. `docs/architecture/beyond-parity.md`, the row of WebGL2 in "What each backend is for":

   ```markdown
   | WebGL2 | Above about 20,000 edges | Instanced, GPU-tessellated curves; dashes and animation in the shader; labels and small nodes as on the canvas; falls back to canvas or SVG |
   ```

## For information

`@wireloom/renderers/canvas` exports what both layers use under names with the letter `ɵ`, as Angular does. They are in `api/renderers-canvas.api.md`, are documented as internal, and no application should use them. An entry point of its own for them would need `packages/renderers/package.json` and a budget; one file cannot import across two entry points.

## Alternatives considered

None: the name was chosen in the brief.

## Meanwhile

The guide and the example use the name.

## Outcome

Applied as proposed.
