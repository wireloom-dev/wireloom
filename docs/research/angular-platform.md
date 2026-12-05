# Research: the Angular 22 platform

Facts about Angular 22 that the design depends on, gathered on 2026-12-05 from the npm registry, the Angular and Angular CLI changelogs, and the Angular sources and documentation at tag `v22.3.2`.

**How to read this.** *Verified* means it was read in a primary source (registry metadata, changelog, source code, a test, or the official docs). *Derived* means it is an inference from the code that no test or document states. Nothing here was confirmed by running an Angular installation; the work package named in the last column of each table re-checks it in code. Risk register: [plan/RISKS.md](../../plan/RISKS.md).

## Versions and requirements

| Fact | Status |
|---|---|
| Latest stable `@angular/core` is 22.3.2 (2026-12-01); `@angular/cli`, `@angular/build`, `ng-packagr` are 22.3.0. No 23.x prerelease exists; v23 is scheduled for about June 2027. | verified |
| Angular 22 requires TypeScript `>=6.0 <6.1`. npm `latest` TypeScript is 7.0.2 and is not supported. | verified |
| Angular 22 requires Node `^22.22.3 \|\| ^24.15.0 \|\| >=26.0.0`. | verified |
| RxJS `^6.5.3 \|\| ^7.4.0`; `zone.js` is an optional peer. | verified |
| Vitest `^4.0.8 \|\| ^5` through `@angular/build:unit-test`; angular-eslint 22.8 is flat-config only (ESLint 9 or 10). | verified |
| Nx 24.1.1 supports Angular up to 22.2; 22.3 needs Nx 24.2 (beta at the time). | verified |

Sources: registry.npmjs.org, angular.dev/reference/versions, angular.dev/reference/releases, the Nx Angular version matrix.

## What changed for library authors

| Fact | Consequence here | Status |
|---|---|---|
| Zoneless is the default since v21. v22 makes `OnPush` the default strategy; `ChangeDetectionStrategy.Eager` replaces the deprecated `Default`. | Components state nothing about change detection and are `OnPush`; the lint rule forbids `Eager`. | verified |
| Stable: signal `input`/`output`/`model`/queries, `effect`, `linkedSignal`, `afterNextRender`, `afterEveryRender`, `afterRenderEffect`, `PendingTasks`, incremental hydration, event replay. | The whole design rests on stable APIs. | verified |
| `NgZone` still exists, but `onStable` and friends never emit when zoneless. | Banned outright in this code base. | verified |
| `@HostBinding`/`@HostListener` exist only for backwards compatibility; `NgClass`/`NgStyle` are discouraged; `NgIf`/`NgFor` are deprecated. | `host` metadata, class and style bindings, built-in control flow. | verified |
| `ComponentFactoryResolver` and `ComponentFactory` were removed in v22. `data-*` attributes no longer bind inputs. Two components matching one element is a compile error (NG8023). | Dynamic components only through `createComponent`; selectors must never overlap. | verified |
| Selectorless components never shipped. | Selectors stay. | verified |
| Style guide (2025): files `user-profile.ts`, class `UserProfile`, no type suffix; `inject()`; `protected` for template-only members; `readonly` on inputs, outputs, models and queries. | Adopted as the naming standard. | verified |
| CLI 22.3 added `@angular/build:library` (Rolldown, Angular Package Format, entry points from the `exports` field of `package.json`) and deprecated the `ng-packagr` builder. | Use the new builder; keep ng-packagr as fallback (risk R9). | verified |
| Angular 22.1 added opt-in CSS custom-property namespacing (`provideCssVarNamespacing()`), which rewrites component styles, library styles included. | Ship global stylesheets, test the interaction (risk R13). | verified |

Sources: angular/angular `CHANGELOG.md`, angular/angular-cli `CHANGELOG.md`, angular.dev guides for zoneless, components, style guide, libraries and testing.

## Dynamic components

| Fact | Status | Re-checked by |
|---|---|---|
| `createComponent()` and `ViewContainerRef.createComponent()` accept `bindings` (`inputBinding(name, () => value)`, `outputBinding`, `twoWayBinding`) and `directives`. Public since 20.0. | verified | WP-010 |
| Binding an input the component does not declare throws NG0315 in dev mode at the first change detection; the throw is dev-only, so production ignores it. | verified / derived | WP-010 |
| `setInput` cannot be used on a component created with `inputBinding` (NG0317). | verified | WP-010 |
| `reflectComponentType(type).inputs` lists `{ propName, templateName, isSignal }`; `templateName` is the public name. | verified | WP-010 |
| The host tag of a dynamic component is the element of its first selector, or `div`. | verified | WP-010 |
| The host is created in the SVG namespace only if the tag is `svg`, or if it is created through a `ViewContainerRef` in an SVG context (since 22.1.4). The standalone `createComponent()` function never passes a namespace. | verified | WP-010 |
| The reliable anchor is an `<ng-container>` directly inside an SVG element. Other anchors (`<ng-template>`, structural directives, control flow, containers inside dynamic hosts) can resolve a wrong namespace: angular/angular#70465, fix closed unmerged on 2026-12-05. | verified (bug), derived (extent) | WP-010 |
| Selectors cannot express a namespace. In the template of a `g[...]` component and in a top-level `<ng-template>` stamped into SVG, **root elements need the `svg:` prefix**; descendants inherit it. Elements written lexically inside `<svg>` need no prefix. | verified | WP-010, WP-120 |

Consequence: custom edges are `g[...]` components or templates, created through a container anchored inside the edge's `<svg>`, and the library reports wrong namespaces in dev mode.

## Hydration

| Fact | Status | Re-checked by |
|---|---|---|
| Server and client DOM must match in structure. Hydration compares node type and tag name only, so attributes, classes and styles may differ; adding, removing or moving nodes may not. | docs / derived | WP-011, WP-301 |
| Views in a container are matched sequentially by component or template id. A mismatch discards every dehydrated view of that container; views nobody claims are removed when the app first becomes stable. | verified | WP-011 |
| A `TemplateRef` passed to and stamped by another component hydrates, provided the declaring component is itself hydrated. `<ng-content>` inside such a template is supported. | verified by Angular's tests | WP-011 |
| `createComponent({ hostElement })` clears the host's children unless hydration data is present; `ViewContainerRef.insert` of an already created view never reuses server DOM. | verified / derived | WP-010 |
| `ngSkipHydration` works only on component hosts; the subtree is emptied and re-rendered. | verified | WP-011 |
| `afterNextRender`, `afterEveryRender` and `afterRenderEffect` do nothing on the server. On the client they run at the end of the tick. | verified | WP-301 |
| `provideClientHydration()` enables incremental hydration and event replay by default in v22. | verified | WP-301 |

Consequences: portals are template registries stamped by outlets (never moved DOM); node and edge views are created by the framework in a stable order; everything visible in the server HTML is computed from signals without render hooks.

## Signals and change detection

| Fact | Status | Re-checked by |
|---|---|---|
| Each component view has one reactive consumer, shared with its embedded views (`@if`, `@for` bodies, stamped templates). A signal change re-executes that component's template with all its embedded views, and nothing else. | verified | WP-012 |
| `markForCheck`, `setInput` and `inputBinding` updates mark every ancestor view dirty. | verified | WP-012 |
| A computed that re-evaluates to an equal value keeps its version, so templates that read it are not re-executed. | verified | WP-012 |
| A component that hosts user components through `createComponent` should not be `OnPush` if those may be `Eager`. | docs | WP-010 |

Consequences: one component per node and per edge is required for fine-grained updates (an `@for` body is not a boundary); high-frequency data reaches user components through signals rather than input bindings where measurements say it matters; equality functions are part of the design.

## `model()` and outputs

| Fact | Status |
|---|---|
| When a parent binds one-way (`[nodes]="x"`), a child `nodes.set()` changes only the child's local value and emits `nodesChange` to nobody. The parent's value overwrites the child's the next time the parent's bound value changes. | verified |
| There is no API to ask whether an output or a model has listeners. | verified |

Consequence: the library cannot detect "controlled mode" by itself. The modes are explicit: two-way binding, one-way binding (flow-local state seeded by the parent), and a `controlled` flag for emit-only. See [public-api.md](../architecture/public-api.md#state-modes).

## Server rendering API

`@angular/ssr` provides `AngularNodeAppEngine`, `createNodeRequestHandler`, `provideServerRendering(withRoutes(...))` and `RenderMode.Server | Client | Prerender`. v22 rejects unrecognised `Host` headers (configure `allowedHosts`) and deprecates `CommonEngine`. Relevant for the SSR fixture (WP-301) and the docs site (WP-320).

## Not verified

- Anything about Angular 23 beyond its schedule.
- Hydration behaviour of component hosts attached manually to `document.body` (not documented; the design avoids it).
- Whether using CSS variable namespacing implies a minimum peer of 22.1 (inference).
