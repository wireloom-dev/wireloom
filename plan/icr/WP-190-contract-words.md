# WP-190: the contract of the directive source names the fields that have no input

Status: done
Requested by: agent-190 on 2026-12-24
Blocks: nothing. The text is behind what the parts around it need.

## Need

`DirectiveSources` says that a node takes `position`, `selected`, `width` and `height`, and that every other change reaches the application through the changeset only. Three fields are written by the flow itself and have no input: `dragging`, `resizing` and `measured`. `wlNode` writes the class `dragging` from the node, the spatial index reads `dragging`, and an application that lays its nodes out reads `measured`. If the source dropped them, a flow written with the directives would behave differently from one with an array. So the source keeps them for as long as the directive exists.

## Smallest change that would work

`packages/primitives/src/lib/contracts/directive-sources.ts`, text only:

```diff
- *   A node takes `position`, `selected`, `width` and `height`, an edge `selected`; every other change
- *   reaches the application through the changeset only.
- * - **Updates.** The entity is there for the first render of the directive.
+ *   A node takes `position`, `selected`, `width` and `height`, an edge `selected`; every other change
+ *   reaches the application through the changeset only. What only the flow writes, `dragging`, `resizing`
+ *   and `measured`, is kept here and is no input.
+ * - **Updates.** The entity is there before the first render is done: all that come in one pass come together.
```

## Alternatives considered

Leave it: the contract and the class then disagree.

## Meanwhile

Nothing waits; the behaviour is tested.

## Outcome

Accepted 2026-12-24 as proposed. Applied on the branch of WP-190.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/contracts/directive-sources.ts`.
