# Code quality standard

The bar for every line that reaches `main`. Wherever possible a rule is enforced by a tool rather than by review, so that work packages written by many different agents read as if one person wrote them. WP-000 turns this document into configuration; if a rule here cannot be automated, WP-000 says so in its report.

## Language and compiler

| Setting | Value |
|---|---|
| TypeScript | `~6.0` (the range Angular 22 supports) |
| `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch` | on |
| `verbatimModuleSyntax`, `isolatedModules` | on (`import type` for types) |
| Angular `strictTemplates`, `strictInjectionParameters`, `strictInputAccessModifiers` | on |
| Angular extended diagnostics | errors |

No `any`. No `@ts-ignore`; `@ts-expect-error` only with a comment explaining why, and only in tests. No non-null assertion on a value that was not checked on the line above. `unknown` plus a type guard at boundaries.

## Kernel rules

For everything in `@wireloom/kernel`. All mechanical, all linted.

- **No imports** except other kernel files: no Angular, no package, no DOM library type at run time.
- **No globals.** `window`, `document`, `Date`, `performance`, `Math.random`, `setTimeout`, `requestAnimationFrame` and `console` are banned. Time and randomness are parameters.
- **Plain data in, plain data out.** Values survive `structuredClone`; no class instances cross the API except the spatial index, which is an interface.
- **No mutation of arguments.** A function returns new values, except that a function whose name ends in `Into` writes into its first argument, `target`, and returns it (for hot paths), and that `updateChildIndex` and `updateConnectionLookup` update the index they are given, replacing the sets and maps in it instead of changing them, and that `SpatialIndex.search` fills the `target` it is given; the spatial index is the one mutable structure, and it says so in its interface.
- **Upstream names and shapes** for everything upstream exports (`getBezierPath`, `applyNodeChanges`, `Node`, `Edge`, ...), so application code and saved documents port unchanged.
- **Ported code names its source.** A file adapted from upstream starts with a comment naming the upstream file and the pinned commit; the package ships the upstream notice in `NOTICE` ([ADR-0011](../adr/0011-angular-native-engine.md)).
- **Every ported function has a differential test** (`*.oracle.spec.ts`) against the pinned upstream function, or a written reason why it cannot.

## Angular rules

For the primitives, the kit and the extensions. All mechanical, all linted.

- **Standalone only.** No NgModules.
- **Signals only.** `input()`, `input.required()`, `output()`, `model()`, `viewChild()`, `contentChildren()`, `computed`, `linkedSignal`, `effect`. Decorator inputs, outputs and queries are banned.
- **`host` metadata**, never `@HostBinding` or `@HostListener`. Class and style bindings, never `ngClass` or `ngStyle`. Built-in control flow, never `*ngIf` or `*ngFor`.
- **`inject()`**, never constructor parameters.
- **Change detection is never stated.** `OnPush` is the default in Angular 22; `Eager` is banned.
- **Zoneless.** `NgZone`, `ChangeDetectorRef.detectChanges`, `ApplicationRef.tick` and anything from `zone.js` are banned. `markForCheck` is banned too: if you need it, something is not a signal. The one exception is `utils/write-back.ts`, which lets a pending array of the application arrive before a transaction is built ([ADR-0031](../adr/0031-when-both-write.md)).
- **Effects are for the outside world.** An effect may touch the DOM or the application's callbacks. It may not copy one signal into another; use `computed` or `linkedSignal`. Never write a signal inside `computed` or while a template executes.
- **Browser code is fenced.** `window`, `document`, `navigator`, `localStorage`, `ResizeObserver`, `IntersectionObserver`, `requestAnimationFrame`, `getComputedStyle`, `matchMedia` may only appear inside `afterNextRender`, `afterRenderEffect`, an event handler, or code reached only from those. The lint rule allows them nowhere else; a server-platform test backs it up.
- **Time goes through the clock.** `requestAnimationFrame`, `setTimeout` and `performance.now` are called only by the `FlowClock` implementations. Everything else asks the clock, so tests are deterministic and the server schedules nothing.
- **No DOM surgery.** No `appendChild`, `insertBefore`, `innerHTML`, `Renderer2` node creation or moving nodes. Structure comes from templates; this is a hydration requirement.
- **Encapsulation is `None` and components have no `styles`.** The kit's CSS lives in `packages/core/styles`, derived from upstream; the primitives ship only `primitives.css`.
- **Members:** `readonly` on every input, output, model, query and injected dependency; `protected` for members used only by the template; `private` otherwise (TypeScript `private`, not `#fields`, so one style is used throughout).
- **Clean-up** through `DestroyRef` or the automatic clean-up of `effect` and `afterRenderEffect`. Registry entries, gesture sessions, pointer captures and clock subscriptions are released with their owner.

## Architecture rules

- **Layers** ([overview](../architecture/overview.md#layers)) are enforced by lint. The kernel imports nothing. Features reach each other through `contracts/` and `tokens/` only. The kit and the extensions import the primitives by package name and use only their public API. `pnpm verify` also checks that every name of the parity matrix resolves and that every stub has an owner (`tools/build/check-contracts.mjs`; `--list` prints the stubs of each work package).
- **No upstream at run time.** Nothing shipped imports `@xyflow/*` or d3. Only `tools/oracle` and the reference applications may.
- **One listener set.** Native pointer, wheel and key listeners are attached by the `InputPipeline` and nowhere else. No `host` listener on a per-node or per-edge element; an interaction is a gesture.
- **One writer.** Entity state changes only through `FlowTransactions`. A feature never writes a state signal of another feature.
- **No behaviour from the DOM.** Library code never decides anything from a class name, a data attribute or a selector query. Parts are found through the `ElementRegistry` and the `HandleRegistry`. Only the kit writes `angular-flow__*` classes, and nothing reads them.
- **Geometry lives in the kernel.** A gesture or a directive that contains position, path or transform arithmetic belongs in a kernel function with a test.
- **A command is a tool.** Every built-in command carries tool metadata: a description a model can act on, an input schema, and the statements `readOnly`, `consequential` and `untrustedContent`. A command that changes state without being a transaction, or that returns something other than plain data, is a defect. Nothing reaches an agent except through `FlowTools` ([ADR-0017](../adr/0017-agent-tools.md)).
- **Extensible by the same door.** A built-in gesture, command, guard or path function is registered through the provider an application would use. If the library needs a private hook, the seam is wrong.
- **No barrel imports inside the library** other than the directory's own `index.ts`; no circular imports (linted).
- **Public API is intentional.** A symbol is public only if it is exported from an entry point and has TSDoc. Everything else is unexported or marked `@internal`.
- **Behaviour matches upstream** unless an ADR documents the deviation. Where React Flow, Svelte Flow and Vue Flow differ, React Flow is the reference.

## Naming

| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case, no type suffix | `node-wrapper.ts`, `node-wrapper.spec.ts` |
| Classes | PascalCase, no `Component`/`Directive`/`Service` suffix | `NodeWrapper`, `Handle` |
| Headless directive classes | `Wl` + PascalCase, because the bare words are data types | `WlNode`, `WlEdge`, `WlHandle` |
| Contracts and defaults | abstract `Thing`, implementation `DefaultThing` | `NodesState`, `DefaultNodesState` |
| Element selectors | `wl-` prefix | `wl-handle` |
| Attribute selectors | `wl` + PascalCase; `exportAs` equals the selector | `wlNoDrag`, `wlNodeType`, `#edge="wlEdge"` |
| Inject functions | `inject` + noun | `injectNodesData` |
| Providers and features | `provide` + noun; `with` + noun inside `provideWireloom()` | `provideFlowGesture`, `withKeymap` |
| Commands | `area.verb` | `viewport.zoomIn`, `selection.delete` |
| Tokens | SCREAMING_SNAKE_CASE | `NODE_CONTEXT` |
| Signals | nouns, no `$` suffix, no `Signal` suffix | `selected`, `nodeIds` |
| Outputs | lowerCamel event names, never a native DOM event name | `nodeDragStop`, `flowError` |
| CSS classes | exactly upstream with `angular-flow` in place of `react-flow` | `angular-flow__node` |

## Documentation in code

- TSDoc on every exported symbol: one sentence of purpose, `@param`, `@returns`, `@example` for anything non-trivial, `@default` on inputs, `@experimental` or `@deprecated` where applicable. Carry upstream's wording where it is accurate.
- Comments explain *why*. A comment that restates the code is deleted in review.
- Every lint suppression carries a reason on the same line.

## Performance budgets

Measured by the benchmark harness (WP-302) against a React Flow 13 build of the same scenario, in the same run, on the same machine and browser.

The owner's requirement (D14): as fast as React Flow or faster in every scenario, with the default options. An option, another renderer or WebAssembly may make a flow faster still, but must not be needed to meet the table.

**The table is the goal. The gate is a limit against regressions**, and both are in `e2e/bench/budgets.json`: `goal` is 1.00 of React Flow, and `measured` has the ratio measured last for each scenario. `node e2e/bench/run.mjs --gate` fails when a ratio is more than 10 percent above that, twice in a row; the file says why 10. Every report says for each scenario whether the goal is met. A ratio above 1.00 that is within its limit is still a goal that is not met.

The gate is the CI job `bench` and a command, and no part of `pnpm verify`: it takes too long, and nothing else may run beside it. Run it before you hand over a change to what runs per node, per edge or per frame. When a scenario gets faster, write the new ratio down with `node e2e/bench/compare.mjs <run> [<run>] --set-limits`, so that it cannot be lost.

| Scenario | Budget |
|---|---|
| Drag one node, 1k and 5k nodes | Frame time no worse than the reference; views re-executed: the node and its connected edges only |
| Pan and zoom, 5k nodes | No worse than the reference; no node view and no edge view re-executed |
| First render, 1k and 5k nodes | No worse than the reference |
| Replace all nodes, select all, marquee, connect, 1k and 5k nodes | No worse than the reference |
| Heap of a mounted flow, 1k nodes | No larger than the reference; reported until it is met |
| Update the data of one node among 10k | One node view re-executed |
| Native listeners of one flow | The same number for 10 nodes and for 10k nodes |
| Closest handle, marquee and visible-element queries at 10k nodes | No node outside the query area is visited |
| Mount and destroy a flow 100 times | No retained heap growth |
| Kernel, primitives and kit entry points, minified and compressed | Set by WP-000 from the first build, then ratcheted, and reported next to the React Flow reference build; additional components cost nothing unless imported, and a flow of the primitives has nothing of the kit (`tools/build/size.mjs`) |

## Accessibility

Parity with upstream is the floor: focusable nodes and edges, keyboard selection, movement and deletion, live announcements, configurable labels. The target is WCAG 2.2 AA for what the library renders; WP-303 produces the gap list and WP-313 closes it.

## Security

- No `innerHTML`, no `bypassSecurityTrust*`, no dynamic code evaluation.
- User-supplied `style` and `domAttributes` go through Angular bindings so sanitisation applies.
- Vendored upstream material is read-only. Upstream test specs run only inside the test runner; nothing from upstream is executed in the build or shipped.
- Guards, interceptors and commands supplied by an application run with the application's privileges; the library never evaluates strings as code.
- **What an agent sends is untrusted input.** It is validated against the schema of the tool before a command sees it, with limits on depth and size; neither the browser nor Angular does this. A string from an agent is never used as HTML, as a selector, as a class name or as a property path.
- **What an agent receives is decided by the application.** Results pass the projection, are plain data, are paged and limited in size, and are marked as untrusted content when they contain labels or `data`: text in a diagram can carry instructions for the agent that reads it.
- **An agent gets no more than a person.** Tools are off until the application provides them; element flags, extents, guards and the state mode apply to an agent's edit; a consequential command waits for the application's confirmation, whatever the protocol offers.
- Dependencies change only through the integrator; lockfile is frozen in CI.

## Review checklist

What a reviewer (human or agent) confirms beyond the automated gates:

1. The change is inside the work package's paths and scope.
2. Every story of the work package is met, and the report names the test that shows it.
3. Tests would fail if the behaviour broke, and they test behaviour rather than implementation.
4. Every signal read in a template or `computed` is one the code means to depend on; no accidental dependency on a whole collection where a per-entity signal exists.
5. Nothing that must appear in the server HTML depends on a render hook.
6. Listeners, registry entries, pointer captures and clock subscriptions are released.
7. A new or changed command has tool metadata, and its description says what it does, what its input means and what comes back.
8. Public names come from the [glossary](../architecture/glossary.md) and follow the mapping rules in [public-api.md](../architecture/public-api.md).
9. Behaviour was compared with the upstream files the brief links, and anything ported says where it came from.
