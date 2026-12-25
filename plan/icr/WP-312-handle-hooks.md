# WP-312: `WlHandle` has `ngDoCheck` and `ngOnDestroy` instead of `ngOnInit` and `ngOnChanges`

Status: done
Requested by: agent-312 on 2026-12-24
Blocks: nothing. The change is on the branch, in a commit of its own with the new `api/primitives.api.md`.

## Need

Angular keeps the inputs of a directive with `ngOnChanges` in two objects per change, and one `SimpleChange` for each input. A flow of 1,000 nodes has 2,000 handles with up to seven inputs, and the objects stay as long as the handle. `ngDoCheck` reads the inputs, which are signals, and compares them with what it knew. Angular itself keeps nothing for it.

## Smallest change that would work

The lifecycle hooks of an exported class are in its API report, so the report changes, and nothing else that an application can see:

```diff
-export class WlHandle implements OnChanges, OnInit {
+export class WlHandle implements DoCheck, OnDestroy {
```

An application that extends `WlHandle` and calls `super.ngOnChanges()` has to call `super.ngDoCheck()`. No example and no extension of this repository does.

## Alternatives considered

- An `effect` per handle: that is what ADR-0032 removed, because it costs time and memory.
- To keep the hooks: about 0.3 KB per node of memory that nobody uses.

## Meanwhile

Nothing waits.

## Outcome

Accepted. Nothing is published yet, and no code of the repository extends `WlHandle`.
