# Code quality standard

The bar for every line that reaches `main`. Wherever possible a rule is enforced by a tool rather than by review, so that forty work packages written by different agents read as if one person wrote them. WP-000 turns this document into configuration; if a rule here cannot be automated, WP-000 says so in its report.

## Language and compiler

| Setting | Value |
|---|---|
| TypeScript | `~6.0` (the range Angular 22 supports) |
| `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch` | on |
| `verbatimModuleSyntax`, `isolatedModules` | on (`import type` for types) |
| Angular `strictTemplates`, `strictInjectionParameters`, `strictInputAccessModifiers` | on |
| Angular extended diagnostics | errors |

No `any`. No `@ts-ignore`; `@ts-expect-error` only with a comment explaining why, and only in tests. No non-null assertion on a value that was not checked on the line above. `unknown` plus a type guard at boundaries.

## Angular rules

All mechanical, all linted.

- **Standalone only.** No NgModules.
- **Signals only.** `input()`, `input.required()`, `output()`, `model()`, `viewChild()`, `contentChildren()`, `computed`, `linkedSignal`, `effect`. Decorator inputs, outputs and queries are banned.
- **`host` metadata**, never `@HostBinding` or `@HostListener`. Class and style bindings, never `ngClass` or `ngStyle`. Built-in control flow, never `*ngIf` or `*ngFor`.
- **`inject()`**, never constructor parameters.
- **Change detection is never stated.** `OnPush` is the default in Angular 22; `Eager` is banned.
- **Zoneless.** `NgZone`, `ChangeDetectorRef.detectChanges`, `ApplicationRef.tick` and anything from `zone.js` are banned. `markForCheck` is banned too: if you need it, something is not a signal.
- **Effects are for the outside world.** An effect may touch the DOM, the engine or the application's callbacks. It may not copy one signal into another; use `computed` or `linkedSignal`. Never write a signal inside `computed`.
- **Browser code is fenced.** `window`, `document`, `navigator`, `localStorage`, `ResizeObserver`, `IntersectionObserver`, `requestAnimationFrame`, `getComputedStyle`, `matchMedia` may only appear inside `afterNextRender`, `afterRenderEffect`, an event handler, or code reached only from those. The lint rule allows them nowhere else; a server-platform test backs it up.
- **No DOM surgery.** No `appendChild`, `insertBefore`, `innerHTML`, `Renderer2` node creation or moving nodes. Structure comes from templates; this is a hydration requirement.
- **Encapsulation is `None` and components have no `styles`.** All CSS lives in `packages/core/styles`, generated from upstream.
- **Members:** `readonly` on every input, output, model, query and injected dependency; `protected` for members used only by the template; `private` otherwise (TypeScript `private`, not `#fields`, so one style is used throughout).
- **Clean-up** through `DestroyRef` or the automatic clean-up of `effect` and `afterRenderEffect`. Every engine instance (`XYPanZoom`, `XYDrag`, ...) is destroyed with its owner.

## Architecture rules

- **Layers** ([overview](../architecture/overview.md#layers)) are enforced by lint. Features reach each other through `contracts/` and `tokens/` only.
- **The engine is wrapped once.** Each `@xyflow/system` class has exactly one integration point. d3 is never imported.
- **No barrel imports inside the library** other than the directory's own `index.ts`; no circular imports (linted).
- **Public API is intentional.** A symbol is public only if it is exported from an entry point and has TSDoc. Everything else is unexported or marked `@internal`.
- **Behaviour matches upstream** unless an ADR documents the deviation.

## Naming

| Thing | Convention | Example |
|---|---|---|
| Files | kebab-case, no type suffix | `node-wrapper.ts`, `node-wrapper.spec.ts` |
| Classes | PascalCase, no `Component`/`Directive`/`Service` suffix | `NodeWrapper`, `Handle` |
| Contracts and defaults | abstract `Thing`, implementation `DefaultThing` | `NodesState`, `DefaultNodesState` |
| Element selectors | `af-` prefix | `af-handle` |
| Attribute selectors | `af` + PascalCase | `afNoDrag`, `afNodeType` |
| Inject functions | `inject` + noun | `injectNodesData` |
| Providers | `provide` + noun | `provideAngularFlowDefaults` |
| Tokens | SCREAMING_SNAKE_CASE | `NODE_CONTEXT` |
| Signals | nouns, no `$` suffix, no `Signal` suffix | `selected`, `nodeIds` |
| Outputs | lowerCamel event names, never a native DOM event name | `nodeDragStop`, `flowError` |
| CSS classes | exactly upstream with `angular-flow` in place of `react-flow` | `angular-flow__node` |

## Documentation in code

- TSDoc on every exported symbol: one sentence of purpose, `@param`, `@returns`, `@example` for anything non-trivial, `@default` on inputs, `@experimental` or `@deprecated` where applicable. Carry upstream's wording where it is accurate.
- Comments explain *why*. A comment that restates the code is deleted in review.
- Every lint suppression carries a reason on the same line.

## Performance budgets

Measured by the benchmark harness (WP-302) against a React Flow 13 build of the same scenario, on the same machine and browser. Provisional until WP-012 and WP-302 produce numbers; WP-312 makes them blocking.

| Scenario | Budget |
|---|---|
| Drag one node, 1k and 5k nodes | Frame time no worse than the reference; views re-executed: the node and its connected edges only |
| Pan and zoom, 5k nodes | No worse than the reference |
| First render, 1k nodes | Within 20 percent of the reference |
| Update the data of one node among 10k | One node view re-executed |
| Mount and destroy a flow 100 times | No retained heap growth |
| Core entry point, minified and compressed | Set by WP-000 from the first build, then ratcheted; additional components cost nothing unless imported |

## Accessibility

Parity with upstream is the floor: focusable nodes and edges, keyboard selection, movement and deletion, live announcements, configurable labels. The target is WCAG 2.2 AA for what the library renders; WP-303 produces the gap list and WP-313 closes it.

## Security

- No `innerHTML`, no `bypassSecurityTrust*`, no dynamic code evaluation.
- User-supplied `style` and `domAttributes` go through Angular bindings so sanitisation applies.
- Vendored upstream material is read-only and never executed in the build.
- Dependencies change only through the integrator; lockfile is frozen in CI.

## Review checklist

What a reviewer (human or agent) confirms beyond the automated gates:

1. The change is inside the work package's paths and scope.
2. Tests would fail if the behaviour broke, and they test behaviour rather than implementation.
3. Every signal read in a template or `computed` is one the code means to depend on; no accidental dependency on a whole array where an id-keyed signal exists.
4. Nothing that must appear in the server HTML depends on a render hook.
5. Engine instances and listeners are released.
6. Public names follow the mapping rules in [public-api.md](../architecture/public-api.md).
7. Behaviour was compared with the upstream files the brief links.
