# WP-417: the names of the animation helpers in the glossary

Status: done
Requested by: agent-417 on 2026-12-24
Blocks: nothing

## Need
The public names of `@wireloom/plugins/animation` are not in `docs/architecture/glossary.md`, which is a shared file.

## Smallest change that would work
Rows at the end of the table under "Plugins":

| Name | Meaning |
|---|---|
| `injectNodeAnimation()`, `NodeAnimation` | `animateNodes`, `cancel`, `running` and `reducedMotion` for the nodes of one flow. |
| `NodeTarget`, `NodeAnimationOptions` | Where a node goes, and the duration and easing of the way. |
| `AnimatedEdge`, `AnimatedEdgeData` | The edge type with a travelling marker, and what it reads from `data`: `shape`, `duration`, `radius`. |
| `WlAlongPath`, `[wlAlongPath]` | The directive that moves an SVG element along a path. Inputs `wlAlongPath`, `wlAlongDuration`. |
| `easeLinear`, `easeCubicIn`, `easeCubicOut`, `easeSineInOut`, `easeBackOut` | Easings for node animations and viewport transitions. The default is `easeCubicInOut` of the kernel. |

## Alternatives considered
None.

## Meanwhile
Nothing waits.

## Outcome

Accepted as proposed; the names are in the glossary. The criterion of 60 fps with 1,000 moving nodes is not met and is passed on to WP-312; the shared mover of nodes is passed on to WP-310.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
