# WP-332: a handle moved by a transform is not measured again

Status: done
Requested by: agent-332 on 2026-12-24
Blocks: "MovingHandles changes handles in the template without calling `injectUpdateNodeInternals()`" (US-332-04), in part
Concerns: WP-125 (measurement of nodes and handles)

## Need

`examples/nodes/moving-handles` moves its target handles with `[style.transform]` while a connection is in progress. A
transform changes no size, so nothing measures the handles again. In Chromium the handle is drawn about 16 screen pixels to
the left of where it was, and the connection line still ends at the old place. The connection succeeds, because the old
place is inside `connectionRadius`. Upstream calls `updateNodeInternals` on every animation frame for 500 ms here.

## Smallest change that would work

Either of:

- `<wl-handle>` asks for its node to be measured when its own `style` or `class` changes, and once more on
  `transitionend` in the node;
- the decision that a handle moved by a transform needs `injectUpdateNodeInternals()`, written in
  `docs/architecture/public-api.md`; the example then calls it, on `transitionend`.

## Alternatives considered

Calling `injectUpdateNodeInternals()` in the example: the story asks for the page without it, and it would hide the gap.

## Outcome

2026-12-24: the second option. A handle moved by a `transform` needs `injectUpdateNodeInternals()`, as in React Flow;
measuring by itself would cost every handle of every flow. Written in `docs/architecture/public-api.md`; the example calls
it on `transitionend`.

Done, checked in the review of WP-310: see `docs/architecture/public-api.md`.
