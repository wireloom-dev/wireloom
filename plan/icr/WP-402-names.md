# WP-402: names of the clipboard plugin

Status: done
Requested by: agent-401 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary has the four commands of the clipboard, but not the names the plugin exports.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `WlClipboard`, `[wlClipboard]`, `#x="wlClipboard"` | The directive that gives a flow copy, cut, paste and duplicate. Inputs `clipboardOffset`, `clipboardPlacement`, `clipboardFilter`, `systemClipboard`. |
| `injectClipboard()`, `FlowClipboard` | `copy`, `cut`, `paste`, `duplicate`, `canCopy`, `canPaste`. |
| `ClipboardContent`, `ClipboardResult` | Nodes and edges that are pasted; the ids an operation was about. |
| `PasteOptions` | Where to paste. |
| `ClipboardFilter` | What of a content may be pasted, and whether it comes from outside of the page. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-clipboard.api.md`.

## Outcome

Accepted as proposed. The names are in the glossary.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
