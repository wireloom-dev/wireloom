# WP-016: let the element registry and the key source read the DOM

Status: done
Requested by: agent-016 on 2026-12-23
Blocks: nothing for this spike (spikes are not linted); it blocks WP-104

## Need
`wl/no-dom-behaviour` forbids `classList.contains`, `hasAttribute`, `closest` and `matches` in library code. Three
behaviours that ADR-0014 and upstream parity require need exactly these, at one place each:

- the classes `nodrag`, `nopan`, `nowheel`, `nokey` are interaction boundaries (ADR-0014);
- `node.dragHandle` is a user's CSS selector (the upstream suite passes `.custom-drag-handle`);
- a key press inside `[contenteditable]` or `.nokey` is not a command (upstream `isInputDOMNode`).

## Smallest change that would work
In `tools/lint/config.mjs`, turn `wl/no-dom-behaviour` off for one file,
`packages/primitives/src/lib/input/element-registry.ts` (final name set by WP-001), and put all three reads there.

## Alternatives considered
Per-line suppressions with a reason: the same effect, spread out. Doing nothing: xyflow markup stops working.

## Meanwhile
The spike reads the DOM in `spikes/016-input-pipeline/input/registry.ts` and `input/pipeline.ts`.

Accepted 2026-12-23: exception added for `lib/input/element-registry.ts`; WP-001 keeps that file name.

## Outcome

Done, checked in the review of WP-310: see `tools/lint/config.mjs`.
