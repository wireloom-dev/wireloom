# WP-408: names of the collaboration package

Status: done
Requested by: agent-408 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names `@wireloom/collab` exports.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `WlCollab`, `[wlCollab]`, `#x="wlCollab"` | The directive that keeps a flow and a Yjs document the same. Its value is the `Y.Doc`, or a map in it. Inputs `collabSeed`, `collabAwareness`, `collabUser`. |
| `injectCollab()`, `FlowCollab` | `participants`, `publish`. |
| `CollabPresence`, `<wl-collab-presence />` | The cursors and selections of the others. |
| `CollabParticipant`, `CollabUser` | Somebody else in the diagram; how somebody is shown to the others. |
| `CollabAwareness`, `AwarenessState` | What the flow needs of the awareness of a Yjs provider; what one client says about itself. |
| `LocalAwareness` | An awareness for clients in one page, for tests and demonstrations. |
| `wireloom` | The map of a `Y.Doc` and the field of the awareness that belong to the flow. |

## Alternatives considered

Other names: say so and I rename. The name of the map and the shape of what is in it are stored by applications, so they cannot change after the first release without a new `format`.

## Meanwhile

The names are in use on the branch and in the golden `api/collab.api.md`.

## Outcome

Accepted as proposed; the names are in the glossary. What hangs on a deleted node stays in the document, hidden, and returns with an undo: right, the other way loses work.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
