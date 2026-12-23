# ADR-0012: Three layers in three packages: kernel, primitives, kit

Status: Accepted for the layering; package names follow decision D1 and the split can still be folded before WP-000 (decision D12) · Date: 2026-12-23

## Context

[ADR-0011](0011-angular-native-engine.md) makes the engine ours. That raises the question xyflow answered with "one engine package, one package per framework": where does each responsibility live, and what is public?

Two facts about Angular decide it.

- Angular libraries that last separate **behaviour** from **look**: the CDK and Angular Aria provide unstyled, composable directives; Material is one consumer of them. Applications with their own design system use the lower layer directly. A flow library that only ships one big component gives Angular developers less than the platform taught them to expect.
- Server rendering, unit tests without a browser, workers and non-Angular tooling (a layout job on a server, a migration script) all need the graph logic **without** Angular and without a DOM.

## Decision

```mermaid
flowchart TB
  X["Extensions<br/>plugins · layout · routing · renderers · compute · collab · devtools"]
  K["@angular-flow/core — the kit<br/>&lt;angular-flow&gt;, built-in node and edge types, Background, Controls, MiniMap,<br/>resizer, toolbars, stylesheet; the xyflow-compatible API and DOM contract"]
  P["@angular-flow/primitives — runtime and headless directives<br/>entity stores, commands, input pipeline, clock, measurement, spatial service;<br/>afFlow, afViewport, afPane, afNode, afHandle, afEdge, ...; inject functions"]
  N["@angular-flow/kernel — pure TypeScript<br/>geometry, graph, changes, edge paths, viewport math, spatial index, interaction sessions"]
  A["@angular/core"]
  X --> K
  X --> P
  K --> P --> N
  P --> A
```

| Layer | Package | May depend on | Contains | Never contains |
|---|---|---|---|---|
| Kernel | `@angular-flow/kernel` | nothing | Data types, math, graph algorithms, change application, interaction sessions as pure state machines, a spatial index | Angular, DOM types, timers, globals, class names |
| Primitives | `@angular-flow/primitives` | kernel, `@angular/core`, `@angular/common` | The per-flow runtime (signals, services, DI tokens) and one headless directive per concept; the composition API | Styles, the xyflow class names, built-in node or edge looks |
| Kit | `@angular-flow/core` | primitives, kernel | The xyflow-compatible component and its additional components as secondary entry points; the stylesheet | Logic that the primitives do not expose |
| Extensions | `@angular-flow/plugins/*` and others | primitives (preferred), kit when they need its components | Everything beyond parity | Changes to the three layers below |

Rules, enforced by lint and by package boundaries:

1. **Imports point down only.** The kernel has an empty dependency list and a lint rule that bans `@angular/*`, DOM lib types and browser globals inside it.
2. **The kit is a customer.** `@angular-flow/core` imports primitives through the package name and uses only their public API. If the kit needs something, it becomes public API of the primitives. A lint rule fails any deep import.
3. **Time and randomness are inputs to the kernel.** A kernel function that needs "now" or an id takes it as a parameter, so results are reproducible on the server, in tests and in a worker.
4. **Class names are output.** Only the kit writes `angular-flow__*` classes. Primitives find things through a typed registry, never through a selector.
5. **Each layer is useful alone.** The kernel runs in Node; the primitives build an editor with the application's own markup and styles; the kit is the drop-in.

Applications install `@angular-flow/core`; it re-exports what a typical application needs from the two layers below, so one import path serves the common case.

## Consequences

- Kernel work needs no Angular knowledge and no browser, is covered by fast unit and property tests, and starts in parallel with the Angular spikes.
- The "dogfooding" rule keeps the headless API honest: the compatible component proves every primitive.
- Three packages to version and publish instead of one. They are released together with one version number.
- An extra hop for readers of the code: behaviour in the kernel, wiring in the runtime, markup in the kit.

## Alternatives considered

- **One package with internal folders.** Simplest to publish. The layering would be a convention instead of a boundary, and the kernel could not be installed without Angular peer warnings.
- **Kernel plus one Angular package** (primitives as a secondary entry point of core). Keeps one install. Rejected as the default because Angular users recognise the CDK/Material split, and extensions should depend on the headless layer without pulling in the kit; it remains the fallback under D12.
- **Kernel in Angular services.** Fewer files, but no server-side or worker reuse and tests that need a TestBed for arithmetic.
