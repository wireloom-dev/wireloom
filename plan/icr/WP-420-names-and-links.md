# WP-420: names of the spatial indexes, and two links to their guide

Status: done
Requested by: agent-420 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the three names the plugin exports, and no guide outside my paths leads to the new page.

## Smallest change that would work

1. `docs/architecture/glossary.md`, in the section of the plugins:

   | Name | Meaning |
   |---|---|
   | `packedRTree`, `dynamicRTree`, `hierarchicalGrid` | Factories for `withSpatialIndex()`, from `@wireloom/plugins/spatial-index`. |

2. `docs/guides/plugins/writing-a-plugin.md`, at the end of "A spatial index": "[Spatial indexes](/guides/plugins-spatial-index) has three that are ready to use."

3. `docs/guides/performance.md`, after point 6: "7. With tens of thousands of nodes, look at the [spatial indexes](/guides/plugins-spatial-index)."

## Alternatives considered

Other names: `packedRTree` is the one `docs/architecture/beyond-parity.md` uses already, and the others follow it.

## Meanwhile

The names are in use on the branch and in `api/plugins-spatial-index.api.md`.

## Outcome

Accepted as proposed and applied.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
