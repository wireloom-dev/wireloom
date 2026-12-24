# WP-335: replacing all edges or nodes makes Angular warn (NG0956)

Status: done
Requested by: agent-335 on 2026-12-24
Blocks: nothing since 029dc5c
Concerns: WP-110 (nodes), WP-120 (edges)

## Need

`setNodes` or `setEdges` with elements of new ids, as `examples/composition/use-react-flow` does (and upstream), replaces
every item of `@for (id of ids(); track id)` in the node and edge renderers. In development mode Angular then writes
NG0956 to the console: the items are tracked "by identity". Loading another document does the same.

## Smallest change that would work

A track function that is not the identity in both renderers (and in the minimap), for example `track key(id)`.

## Alternatives considered

Keeping one id in the new graph of the example: it would hide the warning from the next application that loads a document.

## Meanwhile

Nothing: since main at 029dc5c (a list that is replaced as a whole ends as one view) the warning no longer appears, and
the smoke test of the page asserts that nothing at all is written. This request can be closed.

## Outcome

Done 2026-12-24: repaired on `main` before this request was read.
