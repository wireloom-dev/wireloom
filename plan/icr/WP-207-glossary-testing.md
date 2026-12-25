# WP-207: the names of the testing entry points in the glossary

Status: done
Requested by: agent-207 on 2026-12-23
Blocks: nothing. The names are exported by this branch and are not in the glossary yet

## Need

The glossary has "sample driver", `ManualClock` and `testing-internal/`, and no word for what an application uses.

## Smallest change that would work

`docs/architecture/glossary.md`, a section behind "Configuration and extension points":

```markdown
## Testing an application

Exported by `@wireloom/primitives/testing`, and by `@wireloom/core/testing`, which adds nothing.

| Term | Meaning |
|---|---|
| **harness** | An object that finds a part of a flow in a test, reports its state and acts on it as a user does. |
| `FlowHarness` | A flow, from `FlowHarness.find(fixture, id)`. Finds nodes and edges by id; `connect`, `pan`, `zoom`, `marquee`, `press`, `advance`, `settle`. |
| `NodeHarness`, `EdgeHarness`, `HandleHarness` | One node, edge or handle. |
| `SampleDriver` | The public sample driver. It names elements, and the flow resolves them. |
| `provideWireloomTesting(options)`, `WireloomTestingOptions` | Repeatable flows: ids that count up, sizes from the options, a `ManualClock`, transitions that jump unless `animate` is set. |
| `HandleToPlace` | What the option `handlePosition` is asked about. |
| `PointerOptions`, `DragOptions` | What is special about a sample or a drag of the driver. |
```

## Alternatives considered

Other names: `getFlowHarness()` and a harness on the base classes of `@angular/cdk`. The CDK is not a dependency of the
repository, and an application would have to install it for four classes that need nothing of it.

## Meanwhile

The names are used as above.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
