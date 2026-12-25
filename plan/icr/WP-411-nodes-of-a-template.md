# WP-411: tell a node of a template from one of the array

Status: done
Requested by: agent-411 on 2026-12-24
Blocks: nothing, the guide names the limit

## Need

A node defined by `wlNode` takes back only its position, its size and its selection. Its `parentId`, `hidden` and `data` come from the template, and a write to them is lost without a word. A change of the parent writes a position relative to the new parent as well, and that part is kept: the node jumps. Whoever changes parents has to leave such a node alone.

`NodesState.arrayConnected` tells that for a flow where every node is in the template. In a flow with both kinds nothing public does, so there `wlGrouping` moves a `wlNode` that is dropped on a group. `nodes.changeParent()` does the same without any plugin: a `wlNode` at 250, 50 that gets a parent at 200, 0 ends at 50, 50 on the screen and has no parent (tried in a throwaway test).

## Smallest change that would work

`packages/primitives/src/lib/contracts/nodes-state.ts`:

```ts
/** Whether a node is defined by a directive in a template, so that only its position, size and selection can be written. */
abstract isDeclared(id: string): boolean;
```

The store behind `DefaultNodesState` gets these nodes through `attach()`, so it can tell. With it, `wlGrouping` skips these nodes, and `changeParent()` could do so too and warn in development.

## Alternatives considered

- To compare the node before and after the write: the write is done by then, and the node has moved.
- To refuse to work in every flow that has a `wlNode`: the plugin cannot see that either.

## Meanwhile

`wlGrouping` does nothing in a flow without an array. For a mixed flow the guide says not to group template nodes and to set `[groupOnDrop]="false"`.

## Outcome

Accepted. WP-310 applies it, because the primitives are close to their size limit and another branch is changing the same state. Until then the guide names the limit.

Done 2026-12-24 in WP-310. `changeParent()` moved the node without giving it the parent, as the request says; now it leaves it alone and reports `template-node` in development. `wlGrouping` leaves these nodes out of new groups, collapsing, dissolving and dropping.
