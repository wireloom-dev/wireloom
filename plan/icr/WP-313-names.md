# WP-313: one name for the glossary

Status: done
Requested by: agent-313 on 2026-12-24
Blocks: nothing

## Need

`@wireloom/kernel` exports a new function. It was in the primitives, which had no room for the rest of WP-313.

## Smallest change that would work

`docs/architecture/glossary.md`, in the table of the kernel functions:

| Name | Meaning |
|---|---|
| `getMoveMessage(step, position)` | What the message `node.a11yDescription.ariaLiveMessage` is told about a node moved with a key: the direction in a word and the position in whole numbers. |

The new keys of the message table are data and are listed in the changeset and in the guide; the glossary has no keys.

## Meanwhile

The name is in `api/kernel.api.md`.

## Outcome

The name is in the glossary, in the table of the kernel.
