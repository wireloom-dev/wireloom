# WP-301: a click on a node before hydration is lost

Status: done
Requested by: agent-301 on 2026-12-24
Blocks: US-301-04 (event replay), US-311-02

## Need

Angular records what happens before hydration and repeats it afterwards, but only for listeners it knows from a
template or from `host`. The input pipeline adds its listeners itself, so a click on a node or an edge that comes before
the scripts selects nothing, in both authoring modes. A click on a button inside a toolbar is repeated as it should.

## Smallest change that would work

`packages/primitives/src/lib/flow/wl-flow.ts`:

```ts
host: { class: 'wl-flow', '[attr.id]': 'id()', '(click)': 'replay($event)' },

/** Angular repeats a click from before the hydration for its own listeners only. */
protected replay(event: MouseEvent): void {
  // The phase of a repeated event. Every other click comes through the pipeline.
  if (event.eventPhase === 101) this.scope.injector.get(InputPipeline).replay(event);
}
```

`packages/primitives/src/lib/contracts/input-pipeline.ts` gets `abstract replay(event: MouseEvent): void`, and
`input/default-input-pipeline.ts` implements it. A repeated event has no `composedPath()`, so the path is walked:

```ts
override replay(event: MouseEvent): void {
  const { root } = this;
  if (!root || !take(event)) return;
  const path: EventTarget[] = [];
  for (let node = event.target as Node | null; node; node = node.parentNode) path.push(node);
  this.events.report('click', this.elements.resolve(path, root), event);
}
```

Tried and reverted: the click selects after hydration on `/sized` and `/headless`, a button in a toolbar still gets one
click, and the tests of the primitives and of the kit pass. The contract and the API golden change.

This is a second listener beside the pipeline (ADR-0014), so it needs a word in the ADR. It also makes Angular check for
changes after every click in a flow, which costs little: nothing is marked by it but the view around the flow.

## Alternatives considered

Dispatch a new click on the same element: every listener of the application would hear it twice.

## Meanwhile

`e2e/ssr/known-findings.ts` has "the click is lost" for both modes.

## Outcome

Accepted 2026-12-24, as proposed. The check of the phase is in `InputPipeline.replay()`, which ignores every other click. ADR-0014 says why there is a second listener.

Done, checked in the review of WP-310: see `packages/primitives/src/lib/input/default-input-pipeline.ts`.
