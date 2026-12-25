# WP-406: the names of the drag and drop plugin in the glossary

Status: done
Requested by: agent-406 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary has `wlNodeSource`, `wlDropZone` and `dnd.insert` from the brief at most, not the other names the plugin exports.

## Smallest change that would work

`docs/architecture/glossary.md`, in the section for the plugins:

| Name | Meaning |
|---|---|
| `WlNodeSource`, `[wlNodeSource]` | A palette item. Inputs `nodeSourceTarget`, `nodeSourcePreview`, `nodeSourceTouchAction`; `insert()`, `dragging`. |
| `WlDropZone`, `[wlDropZone]`, `#x="wlDropZone"` | Where items can be dropped. Inputs `dropZoneTypes`, `dropZoneDisabled`, `dropZoneAnnouncement`; `over`, `accepts()`. |
| `NodeSourceItem` | A node without its position and, unless given, without an id. |
| `DndInsertOptions`, `dnd.insert` | The input of the command: a `NodeSourceItem` and a `position`. |
| `NodeSourcePreviewContext` | What the preview template gets: the item and `over`. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-dnd.api.md`.

## Outcome

Accepted as proposed and applied, with `dnd.insert` in the list of commands. The host listeners of the palette item are accepted too: it lies outside of every flow, where no input pipeline listens.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
