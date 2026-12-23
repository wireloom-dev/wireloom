# ADR-0002: Angular 22+, zoneless, signals only

Status: Accepted (project requirement) · Date: 2026-12-05

## Context

The project targets Angular 22 and later only, zoneless, with signals. In Angular 22 zoneless is the default, `OnPush` is the default change detection strategy, and signal inputs, outputs, models, queries, `effect`, `linkedSignal` and the render hooks are stable ([platform research](../research/angular-platform.md)).

## Decision

- The peer range starts at Angular 22 (exact floor: decision D8). No compatibility code for earlier versions.
- All state is signals. Inputs, outputs, two-way bindings and queries use the function APIs. Decorator equivalents, `NgZone`, zone.js, `detectChanges` and `markForCheck` are banned by lint.
- RxJS is not part of the public API. It may be used internally only where a stream is the natural model, and nothing is exposed as an Observable.
- Components never declare a change detection strategy.

## Consequences

- One mental model and one coding style across all work packages.
- Fine-grained updates come from signal dependencies; correctness of those dependencies is a review topic and a test topic (render counters).
- Applications that are not zoneless can still use the library, since signals notify the scheduler either way; applications that mutate plain fields in custom nodes must move to signals.
- No support for Angular 21 or earlier, by design.

## Alternatives considered

- **Support zone-based applications explicitly** (`NgZone.runOutsideAngular` around input handling). Unnecessary with signals and contrary to the requirement.
- **Observables for state.** Extra dependency surface and no benefit over signals for synchronous UI state.
