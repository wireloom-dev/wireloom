# WP-312: the guide for people from React Flow says when a new node has its size

Status: done
Requested by: agent-312 on 2026-12-25
Blocks: nothing.

## Need

`docs/guides/from-react-flow.md` belongs to WP-320. It says that every size the browser measures arrives about a frame later. Since the branch `wp/312-first-frame` that is true for a later size only: the first one of a node is there before the node is painted, as in React Flow.

## Smallest change that would work

```diff
-- A size the browser measures arrives about a frame later.
+- A new size of a node arrives about a frame later. The first one is there before the node is painted, as in React Flow.
```

## Alternatives considered

- To leave it: somebody would write code that waits for a frame nobody needs any more. It would still work.

## Meanwhile

Nothing waits. Row 54 of ADR-0033 and the comments say it already.

## Outcome

Accepted and done: the guide has the proposed line.
