# WP-104: a finger on a node must reach the flow

Status: done
Requested by: agent-104 on 2026-12-23
Blocks: the last criterion of US-104-02 (`touch-action` is suppressed where a gesture can start) for nodes

## Need

`packages/primitives/styles/primitives.css` sets `touch-action: none` on `.wl-pane` and `.wl-handle`, not on `.wl-node`. Nodes are not inside the pane in the headless markup, so they do not get it from there. On a page that scrolls, the browser takes a finger that drags a node and sends `pointercancel`, and the drag is undone. Upstream has the rule from d3-drag, which writes `touch-action: none` on every node.

## Smallest change that would work

```diff
   .wl-node {
     position: absolute;
     box-sizing: border-box;
     transform-origin: 0 0;
     pointer-events: all;
+    touch-action: none;
```

## Alternatives considered

- Write the style from the pipeline: styles are not its business, and it would be too late for the first press.
- Leave it to WP-110 or WP-111: possible, but a node that cannot be dragged needs it too, because a drag of it moves the pane.

## Meanwhile

Nothing waits. The pipeline ends the gesture cleanly when the browser takes the pointer, which is tested.

## Outcome

Accepted 2026-12-23 as proposed. The kit needs nothing: its nodes are inside the pane, whose `touch-action` counts for them.

Done, checked in the review of WP-310: see `packages/primitives/styles/primitives.css`.
