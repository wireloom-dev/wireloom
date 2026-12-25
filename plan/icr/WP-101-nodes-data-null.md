# WP-101: the example `data-updates` takes `null` from `injectNodesData`

Status: done
Requested by: agent-101 on 2026-12-23
Blocks: a green `pnpm verify` of WP-101: `ng build examples` fails on this one line

## Need

US-101-09 and the acceptance criteria of WP-101 say that `injectNodesData(id)` yields `null` without an id and for an unknown node, as upstream's `useNodesData`. The stub returned `undefined`, and the example page was written against the stub. Its helper takes `undefined` and not `null`:

```
apps/examples/src/app/generic-tests/nodes/data-updates/data-updates-node.ts
TS2345: Argument of type 'Pick<Node, "id" | "type" | "data"> | null' is not assignable to parameter of type 'Pick<Node, "data"> | undefined'.
```

## Smallest change that would work

`apps/examples/src/app/generic-tests/nodes/data-updates/data-updates-node.ts`:

```diff
-  protected value(node: Pick<Node, 'data'> | undefined): string | undefined {
+  protected value(node: Pick<Node, 'data'> | null | undefined): string | undefined {
```

It compiles before and after the merge of WP-101, so it can go to `main` first.

## Alternatives considered

- Keep `undefined`: the criterion is not met, and code ported from React Flow that compares with `null` breaks silently.
- Return `null` and declare `undefined`: a wrong type in the public API.

## Meanwhile

Everything else of WP-101 is done. The branch has the behaviour the brief asks for.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `apps/examples/src/app/generic-tests/nodes/data-updates/data-updates-node.ts`.
